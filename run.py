import asyncio, datetime as dt, getpass, ipaddress, os, socket, sys
from pathlib import Path
import uvicorn
from dotenv import load_dotenv
from app import auth

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

def ask_password():
    while True:
        pw = getpass.getpass("Yeni sistem şifresi: ")
        bad = auth.weakness(pw)
        if bad:
            print(bad)
        elif pw != getpass.getpass("Tekrar: "):
            print("Şifreler eşleşmedi.")
        else:
            auth.set_password(pw)
            return

def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()

def make_cert(ip):
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    d = ROOT / "data"
    cert, key, tag = d / "cert.pem", d / "key.pem", d / "cert.ip"
    if cert.exists() and tag.exists() and tag.read_text() == ip:
        return str(cert), str(key)
    k = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "JARVIS")])
    now = dt.datetime.now(dt.timezone.utc)
    san = [x509.DNSName("localhost"), x509.IPAddress(ipaddress.ip_address(ip))]
    c = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(k.public_key())
         .serial_number(x509.random_serial_number()).not_valid_before(now - dt.timedelta(days=1))
         .not_valid_after(now + dt.timedelta(days=365))
         .add_extension(x509.SubjectAlternativeName(san), False).sign(k, hashes.SHA256()))
    cert.write_bytes(c.public_bytes(serialization.Encoding.PEM))
    key.write_bytes(k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    tag.write_text(ip)
    return str(cert), str(key)

async def serve():
    host, port, sport = os.getenv("HOST", "0.0.0.0"), int(os.getenv("PORT", "8000")), os.getenv("HTTPS_PORT")
    ip = lan_ip()
    cfgs = [uvicorn.Config("app.main:app", host=host, port=port, log_level="warning")]
    print(f"\n  J.A.R.V.I.S. çevrimiçi\n  Bu bilgisayar : http://localhost:{port}\n  Ağdaki cihaz  : http://{ip}:{port}")
    if sport:
        cert, key = make_cert(ip)
        cfgs.append(uvicorn.Config("app.main:app", host=host, port=int(sport), ssl_certfile=cert, ssl_keyfile=key, log_level="warning"))
        print(f"  Mikrofon için : https://{ip}:{sport}")
    print("  Durdurmak için Ctrl+C\n")
    await asyncio.gather(*(uvicorn.Server(c).serve() for c in cfgs))

if __name__ == "__main__":
    if "--set-password" in sys.argv or not auth.is_set():
        ask_password()
    try:
        asyncio.run(serve())
    except KeyboardInterrupt:
        pass
