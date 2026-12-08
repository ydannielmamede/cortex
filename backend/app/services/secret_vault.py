import base64
import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from backend.app.core.config import settings

_VAULT_VERSION = "v1"
_HKDF_SALT = b"cortex-secret-vault-salt-v1"
_HKDF_INFO = b"cortex-integration-secrets-aes256gcm"
_NONCE_BYTES = 12


class SecretVaultError(Exception):
    """Erro ao cifrar ou decifrar segredos armazenados no Cortex."""


def _resolve_key_material() -> tuple[bytes, str]:
    if settings.cortex_master_key and settings.cortex_master_key.strip():
        return settings.cortex_master_key.strip().encode("utf-8"), "master_key"
    if settings.session_secret_key and settings.session_secret_key.strip():
        return settings.session_secret_key.strip().encode("utf-8"), "session_secret"
    if settings.auth_password_hash and settings.auth_password_hash.strip():
        return settings.auth_password_hash.strip().encode("utf-8"), "password_hash"
    raise SecretVaultError(
        "Nenhuma chave de criptografia disponível. Configure CORTEX_MASTER_KEY ou AUTH_PASSWORD_HASH no .env."
    )


def _derive_aes_key() -> bytes:
    material, _ = _resolve_key_material()
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=_HKDF_SALT,
        info=_HKDF_INFO,
    )
    return hkdf.derive(material)


def vault_status() -> dict[str, object]:
    try:
        _, source = _resolve_key_material()
    except SecretVaultError:
        return {
            "ready": False,
            "key_source": "unconfigured",
            "dedicated_master_key": False,
            "warning": "Configure CORTEX_MASTER_KEY no .env para habilitar o cofre criptografado.",
        }

    if source == "master_key":
        return {
            "ready": True,
            "key_source": "master_key",
            "dedicated_master_key": True,
            "warning": None,
        }
    if source == "session_secret":
        return {
            "ready": True,
            "key_source": "session_secret",
            "dedicated_master_key": False,
            "warning": (
                "Cofre ativo usando chave derivada de SESSION_SECRET_KEY. "
                "Para isolamento máximo, defina CORTEX_MASTER_KEY no .env."
            ),
        }
    return {
        "ready": True,
        "key_source": "password_hash",
        "dedicated_master_key": False,
        "warning": (
            "Cofre ativo usando chave derivada do hash da sua senha atual. "
            "Defina CORTEX_MASTER_KEY no .env para não perder as chaves salvas caso troque a senha do Cortex."
        ),
    }


def _aad_for(context: str) -> bytes:
    return f"cortex:secret:{context}".encode("utf-8")


def encrypt_secret(plaintext: str, context: str) -> str:
    cleaned = plaintext.strip()
    if not cleaned:
        raise SecretVaultError("O segredo não pode ser vazio.")
    key = _derive_aes_key()
    nonce = secrets.token_bytes(_NONCE_BYTES)
    ciphertext = AESGCM(key).encrypt(nonce, cleaned.encode("utf-8"), _aad_for(context))
    nonce_b64 = base64.urlsafe_b64encode(nonce).decode("ascii")
    ct_b64 = base64.urlsafe_b64encode(ciphertext).decode("ascii")
    return f"{_VAULT_VERSION}:{nonce_b64}:{ct_b64}"


def decrypt_secret(encrypted_value: str, context: str) -> str:
    if not encrypted_value:
        raise SecretVaultError("Nenhum segredo criptografado encontrado.")
    parts = encrypted_value.split(":")
    if len(parts) != 3 or parts[0] != _VAULT_VERSION:
        raise SecretVaultError("Formato de segredo criptografado inválido.")
    try:
        nonce = base64.urlsafe_b64decode(parts[1].encode("ascii"))
        ciphertext = base64.urlsafe_b64decode(parts[2].encode("ascii"))
    except ValueError as error:
        raise SecretVaultError("Segredo criptografado corrompido.") from error

    if len(nonce) != _NONCE_BYTES:
        raise SecretVaultError("Nonce inválido no segredo criptografado.")

    key = _derive_aes_key()
    try:
        plaintext = AESGCM(key).decrypt(nonce, ciphertext, _aad_for(context))
    except InvalidTag as error:
        raise SecretVaultError(
            "Não foi possível decifrar a credencial salva. "
            "Verifique se CORTEX_MASTER_KEY ou a senha principal foi alterada e salve a chave novamente."
        ) from error
    return plaintext.decode("utf-8")


def mask_secret_hint(secret: str) -> str:
    cleaned = secret.strip()
    if len(cleaned) < 8:
        return "••••"
    return f"••••{cleaned[-4:]}"
