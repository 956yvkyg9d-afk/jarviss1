# J.A.R.V.I.S. kurulum (Python 3.10+)

## Mimari
Tarayıcı (HTML/CSS/ES5 JS) → REST → FastAPI → Gemini API (google-genai) ve TTS (edge | gemini | elevenlabs).
STT tarayıcıda çalışır. Şifre argon2 hash olarak data/auth.json içinde durur. Oturum ve sohbet geçmişi bellektedir.

## Klasörler
    run.py  requirements.txt  .env.example
    app/    main.py auth.py personas.py tts.py
    static/ index.html style.css app.js

## Kurulum
1. https://aistudio.google.com/apikey adresinden "Create API key" ile anahtar alın.
2. Proje klasöründe:

       python -m venv .venv
       .venv\Scripts\activate          (Windows)
       source .venv/bin/activate       (macOS/Linux)
       pip install -r requirements.txt
       copy .env.example .env          (macOS/Linux: cp)

3. .env içinde GEMINI_API_KEY alanını doldurun.
4. python run.py  (ilk açılışta şifrenizi sorar). Şifreyi unutursanız: python run.py --set-password

## Bağlanma
Cihazlar aynı ağda olmalı.
- Bilgisayar: http://localhost:8000
- Telefon/tablet: https://<yerel-ip>:8443 (sertifika uyarısında "Gelişmiş > Devam et").
- PlayStation: http://<yerel-ip>:8000. PS4'te İnternet Tarayıcısı'na yazın. PS5'te resmi tarayıcı yoktur; kendinize gönderdiğiniz bir mesajdaki bağlantıyla açmayı deneyebilirsiniz, garanti değildir.

## Güvenlik duvarı
- Windows (yönetici PowerShell):
  New-NetFirewallRule -DisplayName "JARVIS" -Direction Inbound -Protocol TCP -LocalPort 8000,8443 -Action Allow -Profile Private
- Ubuntu: sudo ufw allow 8000/tcp && sudo ufw allow 8443/tcp
- macOS: açılan pencerede Python için gelen bağlantılara izin verin.

## Mikrofon ve HTTPS
Başka cihazdan mikrofon yalnızca HTTPS'te çalışır. Sertifika otomatik üretilir (data/cert.pem).
iPhone/iPad uyarıyı geçtiği hâlde mikrofon çalışmazsa cert.pem dosyasını cihaza gönderip profil olarak yükleyin
ve Ayarlar > Genel > Hakkında > Sertifika Güven Ayarları'ndan etkinleştirin. Alternatif: mkcert.

## Notlar
- HTTP (8000) şifreyi ağda şifrelemeden taşır; yalnızca güvendiğiniz ev ağında kullanın, mümkünse HTTPS'i seçin.
- Portu internete açmayın.
- Sesle geçiş: "Friday'e geç", "Jarvis'e dön", "switch to Karen".
- Bazı tarayıcıların konuşma tanıması internet ister; Firefox'ta yoktur, yazarak kullanın.
