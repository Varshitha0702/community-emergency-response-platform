import json
import logging
import urllib.parse
import urllib.request
import urllib.error
from django.conf import settings

logger = logging.getLogger(__name__)


def get_firebase_config() -> dict:
    """
    Loads Firebase configuration from settings, environment variables, or firebase-applet-config.json.
    """
    import os
    config = {
        'api_key': getattr(settings, 'FIREBASE_API_KEY', '') or os.environ.get('FIREBASE_API_KEY', '') or os.environ.get('VITE_FIREBASE_API_KEY', ''),
        'project_id': getattr(settings, 'FIREBASE_PROJECT_ID', '') or os.environ.get('FIREBASE_PROJECT_ID', '') or os.environ.get('VITE_FIREBASE_PROJECT_ID', ''),
    }

    if not config['api_key'] or not config['project_id']:
        try:
            # Check project root: backend/ -> ..
            config_file = settings.BASE_DIR.parent / 'firebase-applet-config.json'
            if config_file.exists():
                with open(config_file, 'r', encoding='utf-8-sig') as f:
                    data = json.load(f)
                    if not config['api_key']:
                        config['api_key'] = data.get('apiKey', '')
                    if not config['project_id']:
                        config['project_id'] = data.get('projectId', '')
        except Exception as e:
            logger.warning(f"Could not load firebase-applet-config.json: {e}")

    return config


def verify_google_or_firebase_token(id_token: str) -> dict | None:
    """
    Cryptographically verifies Google or Firebase ID token against Google/Firebase servers.
    Validates token integrity, expiration, and issuer.
    Returns verified claims:
        {
            'uid': str,
            'email': str,
            'name': str,
            'picture': str,
            'email_verified': bool,
            'provider': str
        }
    or None if verification fails.
    """
    if not id_token or not isinstance(id_token, str):
        return None

    id_token = id_token.strip()
    if not id_token:
        return None

    fb_cfg = get_firebase_config()
    api_key = fb_cfg.get('api_key')

    # Method 1: Firebase Identity Toolkit lookup (recommended for Firebase Auth tokens)
    if api_key:
        try:
            url = f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={api_key}"
            payload = json.dumps({'idToken': id_token}).encode('utf-8')
            req = urllib.request.Request(
                url,
                data=payload,
                headers={'Content-Type': 'application/json'},
                method='POST',
            )
            with urllib.request.urlopen(req, timeout=6) as response:
                if response.status == 200:
                    res_body = json.loads(response.read().decode('utf-8'))
                    users = res_body.get('users', [])
                    if users:
                        user_info = users[0]
                        email = user_info.get('email', '').strip().lower()
                        uid = user_info.get('localId', '')
                        if email or uid:
                            return {
                                'uid': uid,
                                'email': email,
                                'name': user_info.get('displayName', ''),
                                'picture': user_info.get('photoUrl', ''),
                                'email_verified': user_info.get('emailVerified', False),
                                'provider': 'firebase',
                            }
        except urllib.error.HTTPError as http_err:
            logger.info(f"Firebase Identity Toolkit lookup returned HTTP {http_err.code}")
        except Exception as err:
            logger.warning(f"Firebase Identity Toolkit check failed: {err}")

    # Method 2: Google OAuth tokeninfo (validates Google OAuth ID tokens directly)
    try:
        url = f"https://oauth2.googleapis.com/tokeninfo?id_token={urllib.parse.quote(id_token)}"
        req = urllib.request.Request(url, method='GET')
        with urllib.request.urlopen(req, timeout=6) as response:
            if response.status == 200:
                res_body = json.loads(response.read().decode('utf-8'))
                sub = res_body.get('sub')
                email = res_body.get('email', '').strip().lower()
                if sub and email:
                    return {
                        'uid': sub,
                        'email': email,
                        'name': res_body.get('name', ''),
                        'picture': res_body.get('picture', ''),
                        'email_verified': res_body.get('email_verified') in (True, 'true', 'True'),
                        'provider': 'google',
                    }
    except urllib.error.HTTPError as http_err:
        logger.info(f"Google tokeninfo validation returned HTTP {http_err.code}")
    except Exception as err:
        logger.warning(f"Google tokeninfo check failed: {err}")

    return None
