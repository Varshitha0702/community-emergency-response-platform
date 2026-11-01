import time
import sys
from django.core.management.base import BaseCommand
from django.utils import timezone
from incidents.services import check_and_escalate_open_incidents, get_escalation_timeouts
from incidents.models import Incident


class Command(BaseCommand):
    help = (
        "Runs the automatic emergency incident escalation engine. "
        "Evaluates unacknowledged incidents and advances escalation stages according to configured timeouts."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--interval',
            type=int,
            default=5,
            help="Polling interval in seconds (default: 5)"
        )
        parser.add_argument(
            '--once',
            action='store_true',
            help="Run a single evaluation cycle and exit immediately"
        )
        parser.add_argument(
            '--fast-test',
            action='store_true',
            help="Accelerated test mode: 5s for Tier 1, 10s for Tier 2 (for safe testing without long waits)"
        )
        parser.add_argument(
            '--status',
            action='store_true',
            help="Audit and display status of all active incidents and exit"
        )

    def handle(self, *args, **options):
        interval = options['interval']
        run_once = options['once']
        fast_test = options['fast_test']
        show_status = options['status']

        from django.conf import settings

        if fast_test:
            settings.FAST_TEST_MODE = True
            settings.DEFAULT_PRIMARY_GUARDIAN_TIMEOUT_SECONDS = 5
            settings.DEFAULT_SECONDARY_GUARDIAN_TIMEOUT_SECONDS = 10
            settings.DEFAULT_COMMUNITY_BROADCAST_DELAY_SECONDS = 15
            t1, t2, _ = (5, 10, 15)
            self.stdout.write(self.style.WARNING("[FAST-TEST MODE] Timeouts set to 5s (Tier 1) and 10s (Tier 2)"))
        else:
            settings.FAST_TEST_MODE = False
            t1, t2, _ = get_escalation_timeouts()
            self.stdout.write(self.style.SUCCESS(f"[ESCALATION ENGINE ACTIVE] T1={t1}s, T2={t2}s. Polling every {interval}s."))

        if show_status:
            self.stdout.write(self.style.MIGRATE_HEADING("\n[ACTIVE INCIDENTS AUDIT]:"))
            active_list = Incident.objects.filter(
                status__in=[Incident.Status.OPEN, Incident.Status.ESCALATED],
                acknowledged_at__isnull=True,
                resolved_at__isnull=True
            ).order_by('id')
            if not active_list.exists():
                self.stdout.write("No active unacknowledged incidents in database.")
            for inc in active_list:
                self.stdout.write(
                    f"   Incident #{inc.id}: status={inc.status}, stage={inc.escalation_stage}, "
                    f"created_at={inc.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}, "
                    f"acknowledged={'Yes' if inc.acknowledged_at else 'No'}, "
                    f"responder={inc.assigned_responder or 'None'}"
                )
            self.stdout.write(self.style.SUCCESS(f"\nAudit complete. Total active: {active_list.count()}\n"))
            return

        self.stdout.write(self.style.NOTICE("Press Ctrl+C to stop.\n"))

        cycle = 0
        try:
            while True:
                cycle += 1
                now_str = timezone.now().strftime("%Y-%m-%d %H:%M:%S")

                escalated, details = check_and_escalate_open_incidents(
                    custom_t1=t1,
                    custom_t2=t2,
                    return_details=True
                )
                open_count = len(details)

                if escalated > 0:
                    self.stdout.write(
                        self.style.SUCCESS(f"[{now_str}] Cycle #{cycle}: Escalated {escalated} incident(s). ({open_count} active in scope)")
                    )
                    for d in details:
                        if d['escalated']:
                            self.stdout.write(self.style.SUCCESS(f"   * Incident #{d['id']}: {d['reason']}"))
                        else:
                            self.stdout.write(f"   - Incident #{d['id']} [{d['status']} | {d['stage']}]: {d['reason']}")
                else:
                    terminal_count = sum(1 for d in details if 'terminal' in d['reason'].lower())
                    if open_count == 0:
                        self.stdout.write(f"[{now_str}] Cycle #{cycle}: 0 active unacknowledged incidents found.")
                    elif terminal_count == open_count:
                        self.stdout.write(
                            f"[{now_str}] Cycle #{cycle}: Checked {open_count} active incident(s). 0 escalated (all {open_count} at terminal Tier 3 / awaiting responder resolution)."
                        )
                    else:
                        self.stdout.write(
                            f"[{now_str}] Cycle #{cycle}: Checked {open_count} active incident(s). 0 escalated."
                        )

                    for d in details:
                        self.stdout.write(
                            f"   - Incident #{d['id']} [{d['status']} | {d['stage']}]: {d['reason']}"
                        )

                if run_once:
                    self.stdout.write(self.style.SUCCESS("Single evaluation cycle complete. Exiting."))
                    break

                time.sleep(interval)

        except KeyboardInterrupt:
            self.stdout.write(self.style.NOTICE("\nEscalation engine stopped by user."))
            sys.exit(0)
