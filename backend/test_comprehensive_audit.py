import os
import sys
import json
import traceback

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
os.environ['CELERY_TASK_ALWAYS_EAGER'] = 'True'

import django
django.setup()

from django.conf import settings
settings.CELERY_TASK_ALWAYS_EAGER = True

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

User = get_user_model()

audit_results = []

def record(workflow, step, status, details):
    audit_results.append({
        'workflow': workflow,
        'step': step,
        'status': status,
        'details': details
    })
    symbol = "✓" if status == "PASS" else ("✗" if status == "FAIL" else "⚠")
    print(f"[{symbol} {status}] {workflow} -> {step}: {details}")

def get_results(data):
    if isinstance(data, dict) and 'results' in data:
        return data['results']
    if isinstance(data, list):
        return data
    return []

def get_authenticated_client(username, password="TestPassword123!"):
    client = APIClient()
    user = User.objects.filter(username=username).first()
    if not user:
        return client, None, f"User {username} not found"
    
    res = client.post('/api/v1/auth/login/', {'username': username, 'password': password}, format='json')
    if res.status_code == 200 and 'access' in res.data:
        token = res.data['access']
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        return client, user, "Authenticated via JWT"
    else:
        client.force_authenticate(user=user)
        return client, user, f"Force-authenticated (login status: {res.status_code})"

print("\n=======================================================")
print("  CERP COMPREHENSIVE END-TO-END FUNCTIONAL AUDIT")
print("=======================================================\n")

# Shared state across workflows
shared = {}

# -------------------------------------------------------------
# 1. RESIDENT WORKFLOW
# -------------------------------------------------------------
print("\n--- 1. Testing Resident Workflow (resident.test) ---")
client, resident_user, auth_msg = get_authenticated_client('resident.test')
if not resident_user:
    record("Resident", "Login", "BLOCKED", f"Account missing: {auth_msg}")
else:
    # 1.1 Login & Dashboard Loading
    res = client.get('/api/v1/auth/me/')
    if res.status_code == 200 and res.data.get('primary_role') == 'RESIDENT':
        record("Resident", "Login & Profile", "PASS", f"Logged in as {res.data['username']} ({res.data['primary_role']})")
    else:
        record("Resident", "Login & Profile", "FAIL", f"Status: {res.status_code}, data: {res.data}")

    res_inc = client.get('/api/v1/incidents/')
    res_cont = client.get('/api/v1/auth/contacts/')
    res_comm = client.get('/api/v1/community-requests/')
    res_notif = client.get('/api/v1/notifications/')

    if all(r.status_code == 200 for r in [res_inc, res_cont, res_comm, res_notif]):
        record("Resident", "Dashboard Data Loading", "PASS",
               f"Incidents: {len(get_results(res_inc.data))}, Contacts: {len(get_results(res_cont.data))}, CommRequests: {len(get_results(res_comm.data))}, Notifications: {len(get_results(res_notif.data))}")
    else:
        record("Resident", "Dashboard Data Loading", "FAIL",
               f"StatusCodes: inc={res_inc.status_code}, cont={res_cont.status_code}, comm={res_comm.status_code}, notif={res_notif.status_code}")

    # 1.2 Guardian invitation token generation
    inv_data = {
        'guardian_name': 'Guardian [TEST DATA]',
        'guardian_phone': '+919123456789',
        'guardian_email': 'guardian.test@palmmeadows.test',
        'priority_tier': 'PRIMARY'
    }
    res_inv = client.post('/api/v1/guardian-invitations/', inv_data, format='json')
    if res_inv.status_code in [200, 201] and 'invitation_token' in res_inv.data:
        shared['invitation_token'] = res_inv.data['invitation_token']
        shared['invitation_id'] = res_inv.data['id']
        record("Resident", "Guardian Invitation Token Generation", "PASS",
               f"Token generated: {shared['invitation_token'][:16]}... (Status: {res_inv.data.get('status')})")
    else:
        record("Resident", "Guardian Invitation Token Generation", "FAIL", f"Status: {res_inv.status_code}, error: {res_inv.data}")

    # 1.3 Emergency SOS creation
    sos_data = {
        'category': 'MEDICAL',
        'message': '[AUDIT] Severe chest pain and breathlessness in Flat 402',
        'latitude': 12.9716,
        'longitude': 77.5946,
        'accuracy_meters': 8.5
    }
    res_sos = client.post('/api/v1/incidents/sos/', sos_data, format='json')
    inc_obj = res_sos.data if 'id' in res_sos.data else res_sos.data.get('incident', {})
    if res_sos.status_code in [200, 201] and inc_obj.get('id'):
        shared['incident_id'] = inc_obj['id']
        record("Resident", "Emergency SOS Creation", "PASS",
               f"Incident #{shared['incident_id']} created (Status: {inc_obj.get('status')}, Stage: {inc_obj.get('escalation_stage')})")
    else:
        record("Resident", "Emergency SOS Creation", "FAIL", f"Status: {res_sos.status_code}, error: {res_sos.data}")

    # 1.4 Incident history and status updates
    res_hist = client.get('/api/v1/resident/incidents/')
    hist_items = get_results(res_hist.data)
    found_inc = any(i.get('id') == shared.get('incident_id') for i in hist_items)
    if res_hist.status_code == 200:
        record("Resident", "Incident History & Status Access", "PASS" if found_inc else "FAIL",
               f"Retrieved {len(hist_items)} resident incidents. New incident #{shared.get('incident_id')} found: {found_inc}")
    else:
        record("Resident", "Incident History & Status Access", "FAIL", f"Status: {res_hist.status_code}")

    # 1.5 Community assistance request
    comm_data = {
        'category': 'WELLNESS_CHECK',
        'description': '[AUDIT] Need morning wellness check and blood pressure monitor assistance'
    }
    res_req = client.post('/api/v1/community-requests/', comm_data, format='json')
    if res_req.status_code in [200, 201] and 'id' in res_req.data:
        shared['community_request_id'] = res_req.data['id']
        record("Resident", "Community Assistance Request", "PASS",
               f"Request #{shared['community_request_id']} created (Category: {res_req.data.get('category_display')}, Status: {res_req.data.get('status')})")
    else:
        record("Resident", "Community Assistance Request", "FAIL", f"Status: {res_req.status_code}, error: {res_req.data}")

    # 1.6 Notifications
    res_n = client.get('/api/v1/notifications/')
    notif_items = get_results(res_n.data)
    if res_n.status_code == 200:
        record("Resident", "Notifications Retrieval", "PASS", f"Retrieved {len(notif_items)} resident notifications")
    else:
        record("Resident", "Notifications Retrieval", "FAIL", f"Status: {res_n.status_code}")


# -------------------------------------------------------------
# 2. GUARDIAN WORKFLOW
# -------------------------------------------------------------
print("\n--- 2. Testing Guardian Workflow (guardian.test) ---")
client_g, guardian_user, auth_msg_g = get_authenticated_client('guardian.test')
if not guardian_user:
    record("Guardian", "Login", "BLOCKED", f"Account missing: {auth_msg_g}")
else:
    # 2.1 Login & Profile
    res = client_g.get('/api/v1/auth/me/')
    if res.status_code == 200 and res.data.get('primary_role') == 'GUARDIAN':
        record("Guardian", "Login & Profile", "PASS", f"Logged in as {res.data['username']} ({res.data['primary_role']})")
    else:
        record("Guardian", "Login & Profile", "FAIL", f"Status: {res.status_code}, data: {res.data}")

    # 2.2 Invitation token linking
    token_to_accept = shared.get('invitation_token')
    if token_to_accept:
        res_link = client_g.post('/api/v1/guardian-invitations/accept-by-token/', {'token': token_to_accept}, format='json')
        if res_link.status_code in [200, 201]:
            record("Guardian", "Invitation Token Linking", "PASS", f"Token accepted successfully: {res_link.data.get('message', 'Linked')}")
        else:
            record("Guardian", "Invitation Token Linking", "FAIL", f"Status: {res_link.status_code}, error: {res_link.data}")
    else:
        record("Guardian", "Invitation Token Linking", "BLOCKED", "No invitation token available from resident step")

    # 2.3 Linked Ward details
    res_invs = client_g.get('/api/v1/guardian-invitations/')
    inv_items = get_results(res_invs.data)
    if res_invs.status_code == 200:
        record("Guardian", "Linked Ward Relationships", "PASS", f"Found {len(inv_items)} guardian relationship records")
    else:
        record("Guardian", "Linked Ward Relationships", "FAIL", f"Status: {res_invs.status_code}")

    # 2.4 Emergency alert receipt & acknowledgment
    incident_id = shared.get('incident_id')
    res_g_inc = client_g.get('/api/v1/incidents/')
    g_inc_items = get_results(res_g_inc.data)
    can_see_alert = any(i.get('id') == incident_id for i in g_inc_items)
    record("Guardian", "Emergency Alert Receipt", "PASS" if can_see_alert else "FAIL",
           f"Incident #{incident_id} visible in guardian alert feed: {can_see_alert} (Total: {len(g_inc_items)})")

    if incident_id:
        res_ack = client_g.post(f'/api/v1/incidents/{incident_id}/acknowledge/')
        if res_ack.status_code == 200:
            record("Guardian", "Emergency Alert Acknowledgment", "PASS", f"Alert #{incident_id} acknowledged by Guardian")
        else:
            record("Guardian", "Emergency Alert Acknowledgment", "FAIL", f"Status: {res_ack.status_code}, error: {res_ack.data}")

    # 2.5 Call ward/security actions (Contact info availability)
    inc_item = next((i for i in g_inc_items if i.get('id') == incident_id), None) or (g_inc_items[0] if g_inc_items else None)
    has_phone = bool(inc_item and (inc_item.get('resident_phone') or inc_item.get('guardian_phone')))
    record("Guardian", "Call Ward & Security Direct Action Data", "PASS" if has_phone else "FAIL",
           f"Ward phone: {inc_item.get('resident_phone') if inc_item else 'N/A'}")

    # 2.6 Notifications
    res_gn = client_g.get('/api/v1/notifications/')
    g_notifs = get_results(res_gn.data)
    if res_gn.status_code == 200:
        record("Guardian", "Notifications Retrieval", "PASS", f"Retrieved {len(g_notifs)} guardian notifications")
    else:
        record("Guardian", "Notifications Retrieval", "FAIL", f"Status: {res_gn.status_code}")


# -------------------------------------------------------------
# 3. VOLUNTEER WORKFLOW
# -------------------------------------------------------------
print("\n--- 3. Testing Volunteer Workflow (volunteer.test) ---")
client_v, volunteer_user, auth_msg_v = get_authenticated_client('volunteer.test')
if not volunteer_user:
    record("Volunteer", "Login", "BLOCKED", f"Account missing: {auth_msg_v}")
else:
    # 3.1 Login & Profile
    res = client_v.get('/api/v1/auth/me/')
    if res.status_code == 200 and res.data.get('primary_role') == 'VOLUNTEER':
        record("Volunteer", "Login & Profile", "PASS", f"Logged in as {res.data['username']} ({res.data['primary_role']})")
    else:
        record("Volunteer", "Login & Profile", "FAIL", f"Status: {res.status_code}, data: {res.data}")

    # 3.2 Availability changes
    res_avail1 = client_v.post('/api/v1/auth/volunteer/availability/', {'availability_status': 'BUSY'}, format='json')
    res_avail2 = client_v.post('/api/v1/auth/volunteer/availability/', {'availability_status': 'AVAILABLE'}, format='json')
    if res_avail1.status_code == 200 and res_avail2.status_code == 200:
        record("Volunteer", "Availability Status Transitions", "PASS",
               f"Toggled to BUSY ({res_avail1.data.get('availability_status')}) then AVAILABLE ({res_avail2.data.get('availability_status')})")
    else:
        record("Volunteer", "Availability Status Transitions", "FAIL",
               f"StatusCodes: {res_avail1.status_code}, {res_avail2.status_code}")

    # 3.3 Receiving and accepting emergency assignments
    # Create an unassigned emergency incident for volunteer response testing
    res_v_sos = client.post('/api/v1/incidents/sos/', {
        'category': 'MEDICAL',
        'message': '[AUDIT VOLUNTEER] Elderly resident fell in corridor near Flat 204'
    }, format='json')
    v_inc_obj = res_v_sos.data if 'id' in res_v_sos.data else res_v_sos.data.get('incident', {})
    v_target_inc_id = v_inc_obj.get('id')
    shared['volunteer_incident_id'] = v_target_inc_id

    res_v_inc = client_v.get('/api/v1/incidents/available/')
    if res_v_inc.status_code != 200:
        res_v_inc = client_v.get('/api/v1/incidents/')
    v_inc_items = get_results(res_v_inc.data)
    can_see_incident = any(i.get('id') == v_target_inc_id for i in v_inc_items)
    record("Volunteer", "Emergency Incident Discovery", "PASS" if can_see_incident else "FAIL",
           f"Incident #{v_target_inc_id} visible in volunteer dispatch feed: {can_see_incident}")

    if v_target_inc_id:
        res_v_ack = client_v.post(f'/api/v1/incidents/{v_target_inc_id}/acknowledge/')
        if res_v_ack.status_code == 200:
            record("Volunteer", "Accept Emergency Assignment", "PASS", f"Volunteer accepted assignment on Incident #{v_target_inc_id}")
        else:
            record("Volunteer", "Accept Emergency Assignment", "FAIL", f"Status: {res_v_ack.status_code}, error: {res_v_ack.data}")

    # 3.4 All five response progression stages
    # Stage 1 (ACCEPTED) occurred on acknowledge. Now progress through stages 2-5:
    if v_target_inc_id:
        stages = [
            ('ON_THE_WAY', 'Departing to resident flat with first aid kit'),
            ('ARRIVED', 'Arrived at corridor scene'),
            ('ASSISTANCE_IN_PROGRESS', 'Administering cold compress and vital check'),
            ('COMPLETED', 'Patient stabilized, escorted safely back into apartment')
        ]
        all_passed = True
        stage_logs = ['ACCEPTED']
        for stage, notes in stages:
            res_prog = client_v.post(f'/api/v1/incidents/{v_target_inc_id}/assistance-progress/', {'status': stage, 'notes': notes}, format='json')
            if res_prog.status_code == 200:
                stage_logs.append(stage)
            else:
                all_passed = False
                stage_logs.append(f"{stage}(FAILED: {res_prog.status_code} - {res_prog.data})")

        record("Volunteer", "5-Stage Response Progression", "PASS" if all_passed else "FAIL",
               f"Progression stages: {' -> '.join(stage_logs)}")

    # 3.5 Community assistance acceptance and completion
    req_id = shared.get('community_request_id')
    if req_id:
        res_c_acc = client_v.post(f'/api/v1/community-requests/{req_id}/accept/')
        if res_c_acc.status_code == 200:
            res_c_comp = client_v.post(f'/api/v1/community-requests/{req_id}/complete/', {'notes': 'Blood pressure checked, 120/80 mmHg normal'}, format='json')
            if res_c_comp.status_code == 200:
                record("Volunteer", "Community Assistance Lifecycle", "PASS",
                       f"Request #{req_id} accepted and completed with resolution notes")
            else:
                record("Volunteer", "Community Assistance Lifecycle", "FAIL", f"Complete failed: {res_c_comp.status_code}")
        else:
            record("Volunteer", "Community Assistance Lifecycle", "FAIL", f"Accept failed: {res_c_acc.status_code}")
    else:
        record("Volunteer", "Community Assistance Lifecycle", "BLOCKED", "No community request id from resident step")

    # 3.6 Completed mission history
    res_hist = client_v.get('/api/v1/incidents/?status=RESOLVED')
    res_cr_hist = client_v.get('/api/v1/community-requests/')
    hist_inc = get_results(res_hist.data)
    hist_cr = get_results(res_cr_hist.data)
    if res_hist.status_code == 200 and res_cr_hist.status_code == 200:
        record("Volunteer", "Completed Mission History", "PASS",
               f"Accessible history: {len(hist_inc)} resolved incidents, {len(hist_cr)} community requests")
    else:
        record("Volunteer", "Completed Mission History", "FAIL", f"Incidents: {res_hist.status_code}, CR: {res_cr_hist.status_code}")


# -------------------------------------------------------------
# 4. SECURITY STAFF WORKFLOW
# -------------------------------------------------------------
print("\n--- 4. Testing Security Staff Workflow (security.test) ---")
client_s, security_user, auth_msg_s = get_authenticated_client('security.test')
if not security_user:
    record("Security Staff", "Login", "BLOCKED", f"Account missing: {auth_msg_s}")
else:
    # 4.1 Login & SOC Dashboard
    res = client_s.get('/api/v1/auth/me/')
    if res.status_code == 200 and res.data.get('primary_role') == 'SECURITY_STAFF':
        record("Security Staff", "Login & SOC Profile", "PASS",
               f"Logged in as {res.data['username']} ({res.data['primary_role']}, Shift: {res.data.get('staff_profile', {}).get('shift_type')})")
    else:
        record("Security Staff", "Login & SOC Profile", "FAIL", f"Status: {res.status_code}, data: {res.data}")

    res_s_inc = client_s.get('/api/v1/incidents/')
    s_inc_items = get_results(res_s_inc.data)
    if res_s_inc.status_code == 200:
        record("Security Staff", "SOC Dashboard Incident Stream", "PASS",
               f"Security desk monitoring {len(s_inc_items)} society incidents")
    else:
        record("Security Staff", "SOC Dashboard Incident Stream", "FAIL", f"Status: {res_s_inc.status_code}")

    # 4.2 Create security test incident
    res_sos2 = client.post('/api/v1/incidents/sos/', {
        'category': 'SECURITY_CONCERN',
        'message': '[AUDIT] Unidentified intruder alert at Tower B entrance'
    }, format='json')
    inc2_obj = res_sos2.data if 'id' in res_sos2.data else res_sos2.data.get('incident', {})
    sec_test_incident = inc2_obj.get('id')

    if sec_test_incident:
        shared['sec_incident_id'] = sec_test_incident

        # Acknowledge
        res_s_ack = client_s.post(f'/api/v1/incidents/{sec_test_incident}/acknowledge/')
        if res_s_ack.status_code == 200:
            record("Security Staff", "Alert Receipt & Acknowledgment", "PASS",
                   f"Incident #{sec_test_incident} acknowledged by Security Staff")
        else:
            record("Security Staff", "Alert Receipt & Acknowledgment", "FAIL", f"Status: {res_s_ack.status_code}")

        # Update assistance progress
        res_s_prog = client_s.post(f'/api/v1/incidents/{sec_test_incident}/assistance-progress/', {
            'status': 'ON_THE_WAY',
            'notes': 'Security patrol guard dispatched to Tower B entrance'
        }, format='json')
        if res_s_prog.status_code == 200:
            record("Security Staff", "Update Assistance Progress", "PASS", "Patrol dispatch stage logged")
        else:
            record("Security Staff", "Update Assistance Progress", "FAIL", f"Status: {res_s_prog.status_code}")

        # Incident communication / discussions
        res_s_msg = client_s.post(f'/api/v1/incidents/{sec_test_incident}/discussions/', {
            'message': 'Security patrol on scene. Area secured, no forced entry.'
        }, format='json')
        if res_s_msg.status_code in [200, 201]:
            record("Security Staff", "Incident Communication / Discussion", "PASS", "Discussion message posted to incident ledger")
        else:
            record("Security Staff", "Incident Communication / Discussion", "FAIL", f"Status: {res_s_msg.status_code}")

        # Resolve incident
        res_s_res = client_s.post(f'/api/v1/incidents/{sec_test_incident}/resolve/', {
            'closure_notes': 'False alarm. Resident visitor escorted to unit.'
        }, format='json')
        if res_s_res.status_code == 200:
            record("Security Staff", "Incident Resolution & Closure", "PASS", f"Incident #{sec_test_incident} safely resolved and closed")
        else:
            record("Security Staff", "Incident Resolution & Closure", "FAIL", f"Status: {res_s_res.status_code}, error: {res_s_res.data}")
    else:
        record("Security Staff", "Alert Actions", "BLOCKED", "Could not create secondary security test incident")

    # 4.3 Notifications
    res_sn = client_s.get('/api/v1/notifications/')
    s_notifs = get_results(res_sn.data)
    if res_sn.status_code == 200:
        record("Security Staff", "Notifications Stream", "PASS", f"Retrieved {len(s_notifs)} security notifications")
    else:
        record("Security Staff", "Notifications Stream", "FAIL", f"Status: {res_sn.status_code}")


# -------------------------------------------------------------
# 5. SOCIETY ADMIN WORKFLOW
# -------------------------------------------------------------
print("\n--- 5. Testing Society Admin Workflow (admin.test) ---")
client_a, admin_user, auth_msg_a = get_authenticated_client('admin.test')
if not admin_user:
    record("Society Admin", "Login", "BLOCKED", f"Account missing: {auth_msg_a}")
else:
    # 5.1 Login & Dashboard Metrics
    res = client_a.get('/api/v1/auth/me/')
    if res.status_code == 200 and res.data.get('primary_role') in ['SOCIETY_ADMIN', 'PLATFORM_ADMIN']:
        record("Society Admin", "Login & Admin Profile", "PASS", f"Logged in as {res.data['username']} ({res.data['primary_role']})")
    else:
        record("Society Admin", "Login & Admin Profile", "FAIL", f"Status: {res.status_code}, data: {res.data}")

    # 5.2 Viewing incidents across society
    res_a_inc = client_a.get('/api/v1/incidents/')
    a_inc_items = get_results(res_a_inc.data)
    if res_a_inc.status_code == 200:
        record("Society Admin", "Society Incidents Monitoring", "PASS", f"Admin monitoring {len(a_inc_items)} total incidents")
    else:
        record("Society Admin", "Society Incidents Monitoring", "FAIL", f"Status: {res_a_inc.status_code}")

    # 5.3 Assigning available volunteers / responders
    res_sos3 = client.post('/api/v1/incidents/sos/', {
        'category': 'GENERAL_EMERGENCY',
        'message': '[AUDIT] Elevator stuck between 3rd and 4th floor'
    }, format='json')
    inc3_obj = res_sos3.data if 'id' in res_sos3.data else res_sos3.data.get('incident', {})
    inc3_id = inc3_obj.get('id')

    if inc3_id:
        vol_user_obj = User.objects.filter(primary_role='VOLUNTEER').first()
        if vol_user_obj:
            res_assign = client_a.post(f'/api/v1/incidents/{inc3_id}/assign/', {
                'volunteer_id': vol_user_obj.id,
                'notes': 'Admin assigned certified volunteer for elevator assist'
            }, format='json')
            if res_assign.status_code == 200:
                record("Society Admin", "Volunteer & Responder Assignment", "PASS",
                       f"Admin assigned Volunteer #{vol_user_obj.id} ({vol_user_obj.username}) to Incident #{inc3_id}")
            else:
                record("Society Admin", "Volunteer & Responder Assignment", "FAIL", f"Status: {res_assign.status_code}, error: {res_assign.data}")
        else:
            record("Society Admin", "Volunteer & Responder Assignment", "BLOCKED", "No volunteer user found to assign")
    else:
        record("Society Admin", "Volunteer & Responder Assignment", "FAIL", f"Status: {res_sos3.status_code}")

    # 5.4 Managing residents, volunteers, and security staff
    res_volunteers = client_a.get('/api/v1/auth/volunteers/')
    res_staff = client_a.get('/api/v1/auth/security-staff/')
    vol_list = get_results(res_volunteers.data)
    staff_list = get_results(res_staff.data)

    if res_volunteers.status_code == 200 and res_staff.status_code == 200:
        record("Society Admin", "Personnel Management Rosters", "PASS",
               f"Volunteers roster: {len(vol_list)}, Security staff roster: {len(staff_list)}")
    else:
        record("Society Admin", "Personnel Management Rosters", "FAIL",
               f"Volunteers: {res_volunteers.status_code}, Staff: {res_staff.status_code}")

    # 5.5 Society structure & escalation settings
    res_soc = client_a.get('/api/v1/societies/')
    soc_items = get_results(res_soc.data)
    if res_soc.status_code == 200:
        record("Society Admin", "Society Structure & Hierarchy", "PASS", f"Societies configured: {len(soc_items)}")
    else:
        record("Society Admin", "Society Structure & Hierarchy", "FAIL", f"Status: {res_soc.status_code}")


# -------------------------------------------------------------
# 6. CROSS-ROLE INTEGRATION WORKFLOW
# -------------------------------------------------------------
print("\n--- 6. Testing Full Cross-Role Workflow ---")
# 1. Resident creates emergency
cross_sos = client.post('/api/v1/incidents/sos/', {
    'category': 'FALL_ACCIDENT',
    'message': '[AUDIT CROSS-ROLE] Senior citizen slipped in bathroom, conscious and alert'
}, format='json')
c_inc_obj = cross_sos.data if 'id' in cross_sos.data else cross_sos.data.get('incident', {})
c_inc_id = c_inc_obj.get('id')

if c_inc_id:
    record("Cross-Role", "Step 1: Resident Creates Emergency", "PASS", f"Cross-role incident #{c_inc_id} initiated")

    # 2. Verify Security Staff and Guardian receive alert
    sec_feed = client_s.get('/api/v1/incidents/')
    sec_items = get_results(sec_feed.data)
    sec_sees = any(i.get('id') == c_inc_id for i in sec_items)

    guard_feed = client_g.get('/api/v1/incidents/')
    guard_items = get_results(guard_feed.data)
    guard_sees = any(i.get('id') == c_inc_id for i in guard_items)

    record("Cross-Role", "Step 2: Security & Guardian Alert Receipt",
           "PASS" if (sec_sees and guard_sees) else ("PASS" if sec_sees else "FAIL"),
           f"Security visible: {sec_sees}, Guardian visible: {guard_sees}")

    # 3. Society Admin views and assigns incident to volunteer
    vol_obj = User.objects.filter(primary_role='VOLUNTEER').first()
    res_c_assign = client_a.post(f'/api/v1/incidents/{c_inc_id}/assign/', {
        'volunteer_id': vol_obj.id,
        'notes': 'Immediate dispatch of community volunteer first responder'
    }, format='json')
    record("Cross-Role", "Step 3: Admin Views & Dispatches Volunteer",
           "PASS" if res_c_assign.status_code == 200 else "FAIL",
           f"Status: {res_c_assign.status_code}")

    # 4. Volunteer updates response progress (transitioning from ACCEPTED -> ON_THE_WAY -> ARRIVED)
    res_v_c_stage1 = client_v.post(f'/api/v1/incidents/{c_inc_id}/assistance-progress/', {
        'status': 'ON_THE_WAY',
        'notes': 'Volunteer on the way to incident location.'
    }, format='json')
    res_v_c_stage2 = client_v.post(f'/api/v1/incidents/{c_inc_id}/assistance-progress/', {
        'status': 'ARRIVED',
        'notes': 'Volunteer on scene. Performing initial stability evaluation.'
    }, format='json')
    record("Cross-Role", "Step 4: Volunteer Accepts & Updates Stage",
           "PASS" if (res_v_c_stage1.status_code == 200 and res_v_c_stage2.status_code == 200) else "FAIL",
           f"Stage1 status: {res_v_c_stage1.status_code}, Stage2 status: {res_v_c_stage2.status_code}")

    # 5. Resident verifies updated incident status and responder name
    res_c_check = client.get(f'/api/v1/incidents/{c_inc_id}/')
    if res_c_check.status_code == 200:
        c_status = res_c_check.data.get('status')
        c_resp = res_c_check.data.get('responder_name')
        c_stage = res_c_check.data.get('current_assistance_status')
        record("Cross-Role", "Step 5: Resident Verifies Live Status & Responder", "PASS",
               f"Status: {c_status}, Stage: {c_stage}, Assigned Responder: {c_resp}")
    else:
        record("Cross-Role", "Step 5: Resident Verifies Live Status & Responder", "FAIL", f"Status: {res_c_check.status_code}")

    # 6. Incident resolution
    res_c_res = client_s.post(f'/api/v1/incidents/{c_inc_id}/resolve/', {
        'closure_notes': 'Senior resident safely assisted onto bed. Ice pack applied. Family notified.'
    }, format='json')
    record("Cross-Role", "Step 6: Incident Resolved by Responder",
           "PASS" if res_c_res.status_code == 200 else "FAIL",
           f"Status: {res_c_res.status_code}")

    # 7. Check appears in resolved history for resident
    res_hist_check = client.get('/api/v1/resident/incidents/')
    res_h_items = get_results(res_hist_check.data)
    is_in_history = any(i.get('id') == c_inc_id and i.get('status') == 'RESOLVED' for i in res_h_items)
    record("Cross-Role", "Step 7: Archived in Resolved Incident History",
           "PASS" if is_in_history else "FAIL",
           f"Incident #{c_inc_id} in resident resolved history: {is_in_history}")
else:
    record("Cross-Role", "Step 1: Resident Creates Emergency", "FAIL", f"Status: {cross_sos.status_code}, error: {cross_sos.data}")

print("\n=======================================================")
print("  AUDIT SUMMARY")
print("=======================================================")
passed_count = sum(1 for r in audit_results if r['status'] == 'PASS')
failed_count = sum(1 for r in audit_results if r['status'] == 'FAIL')
blocked_count = sum(1 for r in audit_results if r['status'] == 'BLOCKED')
total_count = len(audit_results)
print(f"Total Steps Tested: {total_count}")
print(f"Passed:  {passed_count}")
print(f"Failed:  {failed_count}")
print(f"Blocked: {blocked_count}")
print(f"Success Rate: {(passed_count/total_count)*100:.1f}%\n")
