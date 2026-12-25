'use strict';
// Panelin Ingilizcesi: dil.js sozlugune eklenir. Her satir "Turkce|English" (ekrandaki metinle TAM ayni).
// Icinde sayi, ad ya da tarih degisen metinler asagidaki KALIPLAR'da. test/dil.test.js ayarlarin tamamini denetler.
(function (root) {
  const SATIRLAR = String.raw`
Kimlik|Identity
bir Seneschal|a Seneschal
Bağlantı durumu|Connection status
Ward: sohbette kurduğu küçük ekran|Ward: a small screen it builds in chat
Olması gereken ama henüz olmamış şeyler|Things that should happen but haven't yet
Kim kimdir, kimin nesi|Who is who, and how they're related
Şimdi etrafa bir bak|Take a look around now
Etrafa baksın|Look around
Bütün bildirimleri ve dışa dönük eylemleri durdurur|Stops all notifications and outward actions
Süreli sus|Mute for a while
Süreli sus seçenekleri|Mute duration options
Bir bağlantı (Telegram, WhatsApp, e-posta, takvim, bildirim) koptu; baştan kurar|A connection dropped (Telegram, WhatsApp, email, calendar, notifications); reconnects it
Bağlantıları onar|Repair connections
Menü|Menu
Evet, benim|Yes, that's me
Susuyor. Bildirim ve dışa dönük eylem yok; yalnızca sessizce not alıyor.|Muted. No notifications or outward actions; it only takes quiet notes.
Konuşabilirsin|You can talk
Yeniden adlandır|Rename
Bu sohbette ara|Search this chat
Bu sohbette ara…|Search this chat…
Temizle|Clear
Kimden|From
Zaman|Time
7 gün|7 days
Onu tamamla|Complete the setup
Ne kadar çok şey görürse o kadar işe yarar. İstediğin zaman Ayarlar'dan değiştirebilirsin.|The more it can see, the more useful it is. You can change this anytime in Settings.
Düşünebiliyor|It can think
tamam|done
Telegram ile telefonuna ulaşabiliyor|It can reach your phone via Telegram
Telegram ayarlarını aç|Open Telegram settings
Ayarla|Set up
E-postanı görebiliyor|It can see your email
E-posta ayarlarını aç|Open email settings
Dosyalarını görebiliyor|It can see your files
Şimdilik gizle|Hide for now
Mesaj eylemleri|Message actions
Kopyala|Copy
Sesli oku|Read aloud
Bunu hatırla|Remember this
Bir iş yaptı|Did something
Düşündü|Thought
Ham düşünce|Raw thought
modelin kendi dili|in the model's own words
↓ Yeni yanıt|↓ New reply
Mesaj|Message
Görsel ekle (yapıştırabilir ya da sürükleyebilirsin)|Add an image (you can paste or drag it)
Konuşarak yaz|Dictate
Yanıtları sesli oku|Read replies aloud
Enter gönderir · Shift+Enter yeni satır ·|Enter sends · Shift+Enter new line ·
komutlar|commands
Bağlam ve kullanım|Context and usage
Gönder|Send
Hatırladıkları, gördükleri, konuştuklarınız ve aklından geçenler. Çizgiler gerçek bağlar: hangi olay hangi anıyı doğurdu. Sürükle, yakınlaş, bir ışığa tıkla.|What it remembers, sees, discusses and thinks. Lines are real links: which event led to which memory. Drag, zoom, click a light.
Temel anılar|Core memories
Anılar|Memories
Konuşmalar|Conversations
Olaylar|Events
İç ses|Inner voice
Gündem ve hatırlatmalar · Google Takvim bağlı değil (Ayarlar → Takvim)|Agenda and reminders · Google Calendar not connected (Settings → Calendar)
Önceki|Previous
Sonraki|Next
Gün|Day
Hafta|Week
Başlık, yer ya da notta ara…|Search title, place or note…
Bu gün için bir şey yok.|Nothing for this day.
Ekle: yarın 15:00 dişçi|Add: dentist tomorrow 3pm
Ne zaman? Tarihi seç ya da başlığa yaz: yarın 15:00 dişçi|When? Pick a date or type it: dentist tomorrow 3pm
: Seneschal'ın sohbette kurduğu küçük ekran. Sohbette "bana … gösteren bir ekran yap" de; beğendiğini buraya kaydet.|: a small screen Seneschal builds in chat. Say "make me a screen that shows …" and save the ones you like here.
Paylaşılan ward'ı yapıştır|Paste a shared ward
Ward'larda ara…|Search wards…
Tür|Type
kayıtlı|saved
geçici|temporary
Olması gereken ama henüz olmamış şeyler. Gelince kendiliğinden kapanır; gelmezse fark eder ve ne yapacağına kendisi karar verir.|Things that should happen but haven't yet. They close on their own when they arrive; if they don't, it notices and decides what to do.
Şu an beklediği bir şey yok. Biri "yarın gönderirim" dediğinde ya da bir şey düzenli gelmeye başladığında burada görünür.|It isn't waiting for anything. When someone says "I'll send it tomorrow" or something starts arriving regularly, it shows up here.
Gündem ve notlar|Agenda and notes
Peşinde olduğu şeyler ve kendine bıraktığı notlar. Kendi kendine düşünmesinin konusu bunlar.|What it is following up on, and notes it left itself. This is what it thinks about on its own.
Gündem ve notlarda ara…|Search agenda and notes…
Durum|Status
açık|open
bitti|done
iptal|cancelled
Gündemi boş. Sınav, teslim ya da beklediğin bir cevaptan bahsedersen takip eder.|Its agenda is empty. Mention an exam, a deadline or a reply you're waiting for and it will follow up.
Tarayıcı|Browser
Pencereyi kapat|Close window
Geri|Back
Yenile|Reload
Adres|Address
Yeni sekme|New tab
Tarayıcı kapalı.|Browser is closed.
Tarayıcıyı göster|Show browser
Ayarlarda ara|Search settings
Ayar bölümleri|Settings sections
Genel|General
Sağlayıcı ve anahtar|Provider and key
Bağlı|Connected
Modeller|Models
Davranış|Behavior
Ekler|Attachments
Görünüm|Appearance
Tema|Theme
Karakter|Character
Efektler|Effects
Çalışma alanı|Workspace
Algı|Perception
Güvenlik|Security
Hafıza ve bağlam|Memory and context
Ses|Voice
Okuma|Reading aloud
Sınırlar|Limits
Bildirimler|Notifications
Kanallar|Channels
Misafirler|Guests
E-posta|Email
Telefon|Phone
Anahtarlar|Keys
Kısayollar|Shortcuts
Oturumlar|Sessions
Veri ve gizlilik|Data and privacy
Hakkında|About
‹ Ayarlar|‹ Settings
Her şey bu bilgisayarda; modele yalnız gereken metin gider.|Everything stays on this computer; only the text it needs goes to the model.
Ekran görüntüsü, kayıt ve paylaşımda görünmesin|Hide from screenshots, recordings and sharing
Pet ve pencere ekran görüntüsüne, kayda ve paylaşıma çıkmaz.|The pet and window don't appear in screenshots, recordings or screen sharing.
Ayar kilidi|Settings lock
Ayar, yetki, dışa aktarma ve silme için şifre koy.|Require a password for settings, permissions, export and deletion.
Şifre koy|Set password
Verileri dışa aktar|Export data
Şifre verirsen dosya şifreli iner.|Set a password to encrypt the file.
AKTAR yaz|Type AKTAR
Şifre (isteğe bağlı)|Password (optional)
İndir|Download
Ayarları yönet|Manage settings
Dosyaya aktar, dosyadan yükle ya da varsayılana dön. Anahtarlar, bağlantılar ve yetkiler değişmez.|Export to a file, import from one, or restore defaults. Keys, connections and permissions stay as they are.
Dışa aktar|Export
İçe aktar|Import
Varsayılana dön|Restore defaults
Yedekle ve sıfırla|Back up and reset
Veri yedeklenir; yeni bir Seneschal doğar.|Your data is backed up; a new Seneschal is born.
SIFIRLA yaz|Type SIFIRLA
Sıfırla|Reset
Kalıcı olarak sil|Delete permanently
Yedek alınmaz, eski yedekler de silinir; geri alınamaz.|No backup is made and old backups are deleted too; this can't be undone.
SIL yaz|Type SIL
Yedekler|Backups
Günlük|Daily
Geri yükle|Restore
Güncellemeden önce|Before an update
Geri yüklemeden önce|Before a restore
Hafıza ve sohbetler o ana döner. Şu anki hali de yedeklenir.|Memory and chats return to that moment. The current state is backed up too.
Ayarlar ve yetkiler değişmez.|Settings and permissions don't change.
Geri yüklendi|Restored
Sen bilgisayar başındayken kimse konuşmasa da düşünür. Bunlar bildirim değil; kendi iç sesi.|While you're at the computer it thinks even when nobody is talking. These aren't notifications; they're its inner voice.
Aklından geçenlerde ara…|Search its thoughts…
Şu an|Now
Şimdi düşün|Think now
Hayatına akan her şey. Neyin önemli olduğuna kendisi karar verir.|Everything flowing into your life. It decides what matters.
Gördüklerinde ara…|Search what it saw…
Kaynak|Source
dosya|file
eposta|email
takvim|calendar
bildirim|notification
ritim|rhythm
yeni|new
not edildi|noted
düşünüldü|considered
hata|error
Kendi kararıyla ya da senin onayınla yaptığı her şey. Her eylem kayıtlıdır.|Everything it did on its own or with your approval. Every action is logged.
Yaptıklarında ara…|Search its actions…
yapıldı|done
gölge|shadow
onay bekliyor|awaiting approval
ertelendi|postponed
reddedildi|rejected
engellendi|blocked
Araç|Tool
Göster|Show
İç işler|Internal
Ayrıntı|Details
senin onayınla|with your approval
Ekranına baktı|Looked at your screen
Sana yazdı|Wrote to you
Tamamını göster|Show all
Seni tanımak için bir soru sordu|Asked a question to get to know you
Senin, insanların ve alışkanlıkların hakkında öğrendikleri.|What it has learned about you, your people and your habits.
Hafızada ara…|Search memory…
bilgi|fact
ilişki|relationship
alışkanlık|habit
tercih|preference
ders|lesson
olay|event
Yerleşik|Settled
Geçici|Temporary
Sönüyor|Fading
Önem|Importance
temel|core
Kendi özeti|Its own summary
Temel|Core
Düzelt|Edit
Unut|Forget
Canlılık|Vividness
Değiştirirsen eski adını unutur; uyanma sözcüğünü yeniden öğret.|If you change it, it forgets its old name; teach the wake word again.
Değiştir|Change
Windows açılınca başlat|Start with Windows
Pencere açmadan arka planda çalışır.|Runs in the background without opening a window.
Dil|Language
Seneschal seninle bu dilde konuşur.|Seneschal talks to you in this language.
Gelişmiş|Advanced
Saat dilimi|Time zone
Saatleri ve hatırlatmaları hangi bölgeye göre hesaplasın.|Which region to use for times and reminders.
Konum|Location
Ollama ücretsiz; ChatGPT aboneliğinle, diğerleri kendi anahtarınla.|Ollama is free; ChatGPT uses your subscription, the others use your own key.
Modeli dene|Test model
Sağlayıcı|Provider
Nerede düşüneceği. Anahtarı olmayanı seçince anahtar alanı açılır.|Where it thinks. Pick one without a key and the key field opens.
Kayıtlı sağlayıcılar|Saved providers
Kullanıma hazır olanlar; tek tıkla geç.|Ready to use; switch with one click.
bulut modeli|cloud model
yerel model|local model
kullanılıyor|in use
ChatGPT aboneliği|ChatGPT subscription
giriş yapıldı|signed in
giriş gerekli|sign-in needed
anahtar kayıtlı|key saved
anahtar gerekli|key needed
Ollama API anahtarı|Ollama API key
Nasıl alınır?|How do I get it?
ollama.com'da hesap aç.|Create an account on ollama.com.
Bilgisayarındaki Ollama için gerekmez.|Not needed for Ollama on your computer.
İsteğe bağlı: hesap kullanımı ve kalan kredi için (ollama.com → Settings → Keys).|Optional: for account usage and remaining credit (ollama.com → Settings → Keys).
Ollama adresi|Ollama address
Genelde değiştirmen gerekmez.|Usually no need to change it.
Anahtarlar şifreli saklanır, gösterilmez.|Keys are stored encrypted and never shown.
Sohbet, kod, görme ve arka plan işleri için hangi model kullanılsın.|Which model to use for chat, code, vision and background work.
Sohbet modeli|Chat model
Seninle konuşurken; araç kullanabilen güçlü bir model.|For talking with you; a strong model that can use tools.
Kodlama modeli|Coding model
Kodla ilgili bir şey sorunca otomatik geçer (boş: sohbet modeli).|Switches automatically for code questions (empty: chat model).
sohbet modeli|chat model
Görme modeli|Vision model
Görsel gönderdiğinde kullanılır; görsel destekli olmalı (ör. glm-5.3-flash).|Used when you send images; must support vision (e.g. glm-5.3-flash).
Arka plan modeli|Background model
Arka plan işleri için; ucuz bir model yeter (boş: sohbet modeli).|For background work; a cheap model is enough (empty: chat model).
Ne kadar derin düşüneceği ve model ulaşılamazsa ne yapacağı.|How deeply it thinks, and what to do if the model is unreachable.
Düşünme düzeyi|Thinking level
Derin daha iyi ama yavaş ve pahalı.|Deep is better but slower and costlier.
Hızlı|Fast
Derin|Deep
Yedek model|Backup model
Ana model yoksa buna geçer; ücretli olabilir.|Used when the main model is unavailable; may cost money.
Yok|None
Cevap bekleme süresi (sn)|Reply timeout (sec)
Yavaş modellerde artır; tüm bekleme sürelerini orantılı uzatır.|Increase for slow models; extends all timeouts proportionally.
Bir istekte en fazla adım|Max steps per request
Tek bir isteği çözmek için en çok kaç şey denesin.|How many things it may try to solve one request.
Kod sorularında kodlama modeline geç|Use the coding model for code questions
Kodla ilgili sorularda kodlama için ayarlı modeli kullanır.|Uses the model set for coding when you ask about code.
Nasıl konuştuğu ve ne sıklıkla kendiliğinden yazdığı.|How it talks and how often it writes on its own.
Ona ek talimat|Extra instructions
Tonunu ve davranışını kendi cümlelerinle yönlendir (ör. 'daha kısa yaz'). Yetki sınırlarını değiştirmez.|Shape its tone and behavior in your own words (e.g. 'write shorter'). Doesn't change permission limits.
ör. Daha kısa yaz, bana "sen" diye hitap et.|e.g. Write shorter, keep it casual.
Saatte en fazla kendiliğinden mesaj|Max unprompted messages per hour
Sen yazmadan bir saatte en çok bu kadar mesaj atar.|The most it writes in an hour without you writing first.
Yeni konuşma aralığı (saat)|New conversation gap (hours)
Bu kadar saat sessizlikten sonra yazarsan yeni bir konuşma başlar.|If you write after this many quiet hours, a new conversation starts.
Sohbete ve kanallara gelen dosyalar.|Files arriving in chat and channels.
En büyük dosya boyutu (MB)|Max file size (MB)
Bundan büyük dosyaları indirmez.|Doesn't download larger files.
Panelin renkleri. Bu tarayıcıda hatırlanır.|Panel colors. Remembered in this browser.
Sistem, koyu ya da açık.|System, dark or light.
Sistem|System
Koyu|Dark
Açık|Light
Kıyafetini kendisi seçer ya da sen seçersin.|It picks its own outfit, or you do.
Kendin seç|Choose yourself
Her sabah kendisi seçsin|Let it choose every morning
Kadın figüre geç|Switch to female figure
Erkek figüre geç|Switch to male figure
Kapüşon|Hood
Kapüşon rengi|Hood color
Üst|Top
Üst rengi|Top color
Aksesuar|Accessory
Tılsım|Charm
Klasik|Classic
Sivri uçlu|Pointed
İpli sweat|Drawstring hoodie
Kürklü parka|Fur-trimmed parka
Ayı kulaklı|Bear ears
Boynuzlu|Horned
Çizgili|Striped
Keşiş|Monk
Siperli yağmurluk|Peaked raincoat
Düşünürken ve yazarken panelin kenarındaki ışık.|The glow at the panel's edge while it thinks and writes.
Panel efektleri|Panel effects
Düşünürken kenarlar tılsım renginde nefes alır.|The edges breathe in its charm color while it thinks.
Hangi klasörleri izlediği ve hangi dosyaları görmezden geldiği.|Which folders it watches and which files it ignores.
İzlenen klasörler|Watched folders
Arama anahtarı (Brave Search)|Search key (Brave Search)
brave.com/search/api'de hesap aç.|Create an account at brave.com/search/api.
Bir plan seç.|Pick a plan.
API Keys'ten anahtarı kopyala.|Copy the key from API Keys.
İnternette araması için. Model Ollama ise gerekmez.|For web search. Not needed when the model is Ollama.
Not kasası|Notes vault
Obsidian ya da Markdown klasörü. Yalnız okur.|An Obsidian or Markdown folder. Read only.
ör. C:\Users\Ad\Notlar|e.g. C:\Users\Name\Notes
Yeni dosya bekleme süresi (sn)|New file delay (sec)
Bir dosya gelince inmesi bitsin diye bu kadar bekler.|Waits this long for a new file to finish downloading.
Görmezden geldiği dosya uzantıları|Ignored file extensions
Virgülle ayır (ör. .tmp, .part).|Separate with commas (e.g. .tmp, .part).
Neleri görebileceği; ne anlama geldiğine kendisi karar verir.|What it can see; it decides what it means.
Diğer uygulamaların bildirimlerini görsün|See other apps' notifications
Yetişkin içeriği görmesin|Don't see adult content
Bildirim, indirilen dosya ve uygulama adlarında.|In notifications, downloaded files and app names.
Görmeyeceği kelimeler ve siteler|Words and sites it won't see
Virgülle ayır.|Separate with commas.
ör. sitename, kelime|e.g. sitename, word
Görmeyeceği uygulamalar|Apps it won't see
Virgülle ayır (ör. Spotify, Steam).|Separate with commas (e.g. Spotify, Steam).
Aklından geçen (dakika)|Idle thoughts (minutes)
Başındayken bu aralıkla kendi kendine düşünür (0 = kapalı).|While you're there, it thinks on its own this often (0 = off).
Etrafa bakma aralığı (dakika)|Look-around interval (minutes)
Kimse bir şey demese de bu aralıkla etrafa bakar (0 = kapalı).|Looks around this often even if nobody says anything (0 = off).
Başında sayılma süresi (sn)|Presence timeout (sec)
Bu kadar saniye dokunmazsan başında sayılmazsın.|After this many seconds without input, you count as away.
Fark etmek serbest; dışarıya dokunan işler senin yetkinle olur.|Noticing is free; anything outward needs your permission.
Günlük mesaj sınırı|Daily message limit
Onayınla bile bir günde en fazla bu kadar mesaj gider.|Even with your approval, no more than this many messages go out per day.
Günlük e-posta sınırı|Daily email limit
Onayınla bile bir günde en fazla bu kadar e-posta gider.|Even with your approval, no more than this many emails go out per day.
Başkasına mesaj göndermek|Messaging other people
Gölge|Shadow
Sorsun|Ask
Serbest|Free
Bilgisayarda değişiklik yapan komutlar|Commands that change the computer
Senin adına e-posta göndermek|Sending email on your behalf
Kendi kararıyla web sayfası açmak (sen sormadan)|Opening web pages on its own (unasked)
Kendi kararıyla internette aramak (sen sormadan)|Searching the web on its own (unasked)
Kendi tarayıcısında tıklamak, yazmak (ve sormadan sayfa açmak)|Clicking and typing in its own browser (and opening pages unasked)
Bağladığın MCP sunucularının araçlarını kullanmak|Using tools of the MCP servers you connected
Kendine yeni beceri (betik) yazıp kaydetmek|Writing and saving new skills (scripts) for itself
Yazdığı becerileri çalıştırmak|Running the skills it wrote
Kendine yeni entegrasyon (MCP sunucusu) kurmak|Installing new integrations (MCP servers) for itself
Kendiliğinden bir misafire cevap yazmak|Replying to a guest on its own
: yapmaz, raporlar.|: doesn't act, only reports.
: önce sorar.|: asks first.
: sormadan yapar (riskli komut yine sorulur). Bunları yalnız sen değiştirirsin. Polis ve acil servis asla aranmaz.|: acts without asking (risky commands are still asked). Only you can change these. Police and emergency services are never called.
Neleri aklında tutacağı ve kayıtları ne kadar sakladığı.|What it keeps in mind and how long it stores records.
Hatırladığı son mesaj sayısı|Recent messages remembered
Cevap verirken kaç önceki mesajı hatırlasın; çoksa maliyet artar.|How many earlier messages to recall when replying; more costs more.
Hatırlanan önceki konuşma sayısı|Past conversations remembered
Yeni konuşmada geçmiş kaç konuşmanın özetini aklında tutsun.|How many past conversation summaries to keep in mind in a new one.
Cevap verirken bakılan anı sayısı|Memories checked when replying
Konuya uyan en çok kaç eski anıyı hatırlasın (0 = hiç).|The most related memories to recall (0 = none).
Kendini gözden geçirme aralığı (saat)|Self-review interval (hours)
Bu kadar saatte bir yaşadıklarını düşünüp not çıkarır (0 = kapalı).|Reflects on what happened and takes notes this often (0 = off).
Hafıza taraması (kaç günde bir)|Memory sweep (every N days)
Hafızasını tarar: kopyaları birleştirir, eskiyeni atar (0 = kapalı).|Sweeps its memory: merges duplicates, drops what's outdated (0 = off).
Hafıza taraması saati|Memory sweep hour
Taramanın yapılacağı saat (0-23).|The hour the sweep runs (0-23).
Eski kayıtları saklama süresi (gün)|Keep old records for (days)
Bundan eski ham kayıtlar silinir; konuşmalar ve anılar silinmez.|Older raw records are deleted; conversations and memories are not.
Yanıtları sesli okuması ve acil durumda konuşması.|Reading replies aloud and speaking in urgent cases.
Yalnızca bu tarayıcıda.|Only in this browser.
Acil durumda bilgisayardan söyle|Speak through the computer when urgent
Acil bir şeyi hoparlörden söyler; odadakiler duyabilir.|Says urgent things through the speakers; others in the room may hear.
Ctrl+Alt+Boşluk ya da mikrofon; susunca durur.|Ctrl+Alt+Space or the microphone; stops when you go quiet.
Doğal Türkçe ses için ElevenLabs anahtarı, sesi ve modeli.|ElevenLabs key, voice and model for a natural voice.
ElevenLabs anahtarı|ElevenLabs key
elevenlabs.io'da hesap aç.|Create an account at elevenlabs.io.
Sol altta profil → API Keys → Create.|Profile at bottom left → API Keys → Create.
Ücretsiz planla başlayabilirsin.|You can start with the free plan.
Doğal Türkçe ses için. Bu bilgisayarda şifreli saklanır.|For a natural voice. Stored encrypted on this computer.
Kayıtlı|Saved
Ses kodu (voice ID)|Voice ID
ElevenLabs'ta Voices bölümünde sesin yanındaki kod.|The code next to the voice in ElevenLabs' Voices section.
ör. ElevenLabs > Voices > ID|e.g. ElevenLabs > Voices > ID
Ses modeli|Voice model
v4 Turbo hem duygulu hem hızlı; Flash en ucuzu.|v4 Turbo is expressive and fast; Flash is the cheapest.
v4 Turbo (önerilen)|v4 Turbo (recommended)
Konuştuklarımı yazıya çevirsin|Transcribe my speech
Ses kaydı saklanmaz.|Audio isn't kept.
Yazıya çeviren|Transcription
ElevenLabs daha doğru ve hızlı; bu bilgisayarda ses dışarı çıkmaz.|ElevenLabs is faster and more accurate; on this computer, audio never leaves it.
ElevenLabs, olmazsa bu bilgisayar|ElevenLabs, otherwise this computer
Yalnız ElevenLabs|ElevenLabs only
Yalnız bu bilgisayar (yavaş)|This computer only (slow)
Adımı duyunca dinlesin (“Hey …”)|Listen when it hears its name (“Hey …”)
Adını duyunca dinler. Ses bu bilgisayarda çözülür; yalnız adınla başlayan cümle ElevenLabs’e gider.|Listens when it hears its name. Audio is processed on this computer; only sentences starting with the name go to ElevenLabs.
Adımı duyunca dinlemesi için ses modeli|Speech model for the wake word
Adımı öğret|Teach the wake word
Başla|Start
Soru sorunca cevabımı dinlesin|Listen for my answer after a question
Soru sorunca cevabını birkaç saniye dinler.|After asking a question, it listens for a few seconds.
Sesli konuşunca sesli cevap versin|Answer by voice when I speak
Telegram'da sesli mesajla.|With a voice message on Telegram.
Sesi dene|Test voice
Kayıtlı sesle kısa bir cümle okur.|Reads a short sentence with the saved voice.
Dene|Test
Kendiliğinden sesli söyleme (saatte en fazla)|Unprompted speech (max per hour)
Fazlası yazılı gider (0 = hiç; acil hariç).|The rest is sent as text (0 = never; except urgent).
Sesli okumanın uzunluğu ve ücret kontrolü.|Reading length and cost control.
Tek seferde okunan en uzun metin (harf)|Longest text read at once (characters)
Bundan uzun cevaplarda sesli okuma kısaltılır.|Longer replies are shortened when read aloud.
Dakikada en fazla ses|Max voice messages per minute
Bir dakikada en çok bu kadar mesaj seslendirilir (ücret kontrolü).|At most this many messages are voiced per minute (cost control).
Ne zaman, nereden haber vereceği.|When and where it notifies you.
Sessiz saatler|Quiet hours
Sessiz saatler (bitiş)|Quiet hours (end)
Bu saatlerde olaylar seni uyandırmaz; sabah akışta görürsün.|Events won't wake you during these hours; you'll see them in the morning.
Telefona (Telegram) ne gitsin|What goes to your phone (Telegram)
Telefonuna hangi haberlerin düşeceğini seç.|Choose which updates reach your phone.
Discord'a ne gitsin|What goes to Discord
Discord bağlıysa hangi haberlerin oraya düşeceğini seç.|If Discord is connected, choose which updates go there.
Önemli olanlar|Important ones
Yalnız acil olanlar|Urgent only
Hiçbiri (yalnız cevaplar ve tehlike alarmı)|None (only replies and danger alerts)
Çalışma modları|Focus modes
Her satıra bir mod: ad ve o modda ne önemli.|One mode per line: its name and what matters in it.
Ders: hocalar, sınavlar ve ödevler önemli; gerisi bekleyebilir|Study: teachers, exams and homework matter; the rest can wait
Bana masaüstü bildirimiyle haber versin|Notify me on the desktop
Sana bir şey söylediğinde ekranın köşesinde küçük bir bildirim çıkar.|Shows a small notification in the corner when it tells you something.
Acil bir şeyi görmezsem tekrar ulaşsın|Try again if I miss something urgent
Sırayla dener; yazınca ya da "Gördüm" deyince durur.|Tries each step in turn; stops when you write or say "Seen".
Telegram'a tekrar yazsın (dakika sonra)|Message Telegram again (minutes later)
0: bu adım yok.|0: skip this step.
Bilgisayardan sesli seslensin (dakika sonra)|Call out from the computer (minutes later)
İçeriği söylemez. 0: kapalı.|Doesn't say the content. 0: off.
Son çare: haber vereceği kişi|Last resort: person to notify
Sana hiçbir yoldan ulaşamazsa ona onaysız yazar; mesajın içeriği gitmez. Boş: kapalı.|If it can't reach you at all, it writes to them without approval; the content isn't shared. Empty: off.
WhatsApp'taki adıyla, ör. Annem|Their name in WhatsApp, e.g. Mom
Kişiye haber (dakika sonra)|Notify the person (minutes later)
Hiç haber alamazsa (saat)|If it hears nothing (hours)
Bu kadar saat senden hiç haber gelmezse sorar. 0: kapalı.|Checks on you if it hears nothing for this many hours. 0: off.
Acil olanlar sessiz saatte de gelsin|Let urgent ones through quiet hours
Kapatırsan acil şeyler bile sabahı bekler.|If off, even urgent things wait until morning.
Bilgisayar başında değilken de ulaşsın.|So it can reach you away from the computer.
Henüz bağlanmadı|Not connected yet
Telegram'da|On Telegram, write to
'a yaz,|, send
de ve bir ad ver.|and give it a name.
Verdiği anahtarı aşağıya yapıştır; kendiliğinden kaydolur.|Paste the key it gives you below; it saves automatically.
Kendi botuna bir mesaj at; ekranda çıkan "Evet, benim" ile sahiplen.|Send your bot a message, then claim it with "Yes, that's me" on screen.
Telegram'da @BotFather'ı aç.|Open @BotFather on Telegram.
/newbot yaz; bota bir ad ve kullanıcı adı ver.|Send /newbot; give the bot a name and username.
Verdiği anahtarı buraya yapıştır.|Paste the key it gives you here.
BotFather'ın verdiği anahtar. Bu bilgisayarda şifreli saklanır.|The key from BotFather. Stored encrypted on this computer.
Discord'dan özel mesajla konuşursunuz.|You talk over Discord direct messages.
Discord Developer Portal'da bir uygulama aç; Bot sekmesinde|Create an app in the Discord Developer Portal; on the Bot tab, turn on
'i aç.|.
Bot anahtarını aşağıya yapıştır; kendiliğinden kaydolur.|Paste the bot key below; it saves automatically.
Bota özel mesaj at. Yalnız uygulamanın sahibine cevap verir.|Send the bot a direct message. It only answers the app's owner.
Discord bot anahtarı|Discord bot key
discord.com/developers/applications'a gir.|Go to discord.com/developers/applications.
New Application → soldan Bot.|New Application → Bot on the left.
Reset Token → kopyala, buraya yapıştır.|Reset Token → copy it and paste it here.
Developer Portal → Bot → Token. Bu bilgisayarda şifreli saklanır.|Developer Portal → Bot → Token. Stored encrypted on this computer.
Discord ya da Telegram'dan sana değil ona yazanlarla konuşur.|Talks to people who write to it, not to you, on Discord or Telegram.
Misafirlerle konuşsun|Talk to guests
Kapalıyken cevap vermez, yalnız sana haber verir.|When off, it doesn't reply; it only lets you know.
Henüz kimse yazmadı.|Nobody has written yet.
Herkes yabancı başlar. Yabancı senin hakkında hiçbir şey öğrenemez; tanıdık yalnız müsait olup olmadığını, yakın bugünkü programını da duyar.|Everyone starts as a stranger. Strangers learn nothing about you; acquaintances only hear whether you're available; close ones also hear today's schedule.
Gelen mesajları ve dosyaları görür; senin onayınla mesaj gönderebilir.|Sees incoming messages and files; can send messages with your approval.
Dikkat:|Warning:
Bu bağlantı resmi değil (WhatsApp Web üzerinden çalışır). WhatsApp bu tür bağlantıları tespit edip numarayı engelleyebilir. Riski azaltmak için Seneschal mesajları okur; göndermek her zaman yetki kapısından geçer (varsayılan gölge: sen "yap" demedikçe tek mesaj gitmez; günde en fazla 3).|This connection is unofficial (it runs over WhatsApp Web). WhatsApp may detect it and block the number. To lower the risk, Seneschal reads messages; sending always goes through the permission gate (shadow by default: nothing is sent unless you say so; at most 3 a day).
Gelen postalarını görür; önemli olanı söyler, gerisini sessizce not eder.|Sees your incoming mail; tells you what matters and quietly notes the rest.
Bağlan ve dene|Connect and test
E-postayı izle|Watch email
Gelen kutusuna belirli aralıklarla bakar.|Checks the inbox at intervals.
Hızlı kurulum|Quick setup
Sağlayıcını seç; sunucu ayarları dolar.|Pick your provider; server settings fill in.
E-posta adresi|Email address
İzlenecek hesap.|The account to watch.
ad@ornek.com|name@example.com
E-posta uygulama şifresi (Gmail)|Email app password (Gmail)
Google Hesabı → Güvenlik.|Google Account → Security.
2 Adımlı Doğrulama açık olmalı.|2-Step Verification must be on.
"Uygulama şifreleri"nden yeni şifre oluştur.|Create a new password under "App passwords".
16 haneli şifreyi buraya yapıştır.|Paste the 16-character password here.
Normal şifren değil: Google Hesabı → Güvenlik → Uygulama şifreleri.|Not your normal password: Google Account → Security → App passwords.
Gelen sunucu (IMAP)|Incoming server (IMAP)
Gelen postaların okunduğu sunucu.|The server incoming mail is read from.
IMAP bağlantı noktası|IMAP port
Genelde 993.|Usually 993.
Giden sunucu (SMTP)|Outgoing server (SMTP)
Gönderme yetkisi verirsen kullanılır.|Used if you allow sending.
SMTP bağlantı noktası|SMTP port
Genelde 465 ya da 587.|Usually 465 or 587.
Bakma aralığı (dakika)|Check interval (minutes)
Gelen kutusuna kaç dakikada bir bakılsın.|How often to check the inbox.
Okunan en uzun posta (KB)|Longest email read (KB)
Bundan büyük postaların yalnızca baş kısmını okur.|Reads only the beginning of larger emails.
Göndermek her zaman yetki kapısından geçer. Şifre şifreli saklanır; postalar kutunda kalır, hiçbiri silinmez.|Sending always goes through the permission gate. The password is stored encrypted; mail stays in your inbox and nothing is deleted.
Google Takvimini yalnızca okur: ders programı, teslimler, davetler.|Only reads your Google Calendar: classes, deadlines, invitations.
Bilgisayarda|On your computer, open
→ takviminin yanındaki ⋮ →|→ the ⋮ next to your calendar →
Ayarlar ve paylaşım|Settings and sharing
En altta|At the bottom, under
Takvimi entegre et|Integrate calendar
iCal biçiminde gizli adres|Secret address in iCal format
'i kopyala.|: copy it.
Aşağıya yapıştır. Birden fazla takvim için adresleri virgülle ayır.|Paste it below. Separate multiple calendar addresses with commas.
Gizli iCal adresi|Secret iCal address
Google Takvim → Ayarlar.|Google Calendar → Settings.
Soldan takvimini seç.|Pick your calendar on the left.
"iCal biçiminde gizli adres"i kopyala.|Copy "Secret address in iCal format".
Bir şifre gibidir; bu bilgisayarda şifreli saklanır.|Treat it like a password; it's stored encrypted on this computer.
Takvime kaç dakikada bir bakılsın.|How often to check the calendar.
Etkinlikten ne kadar önce haberdar olsun (dk)|Heads-up before events (min)
Etkinliğe bu kadar dakika kala hatırlatmayı düşünür.|Considers a reminder this many minutes before an event.
Takvimi okur, yazamaz. Adres sızarsa Google Takvim'de|Reads the calendar but can't write to it. If the address leaks, renew it in Google Calendar with
ile yenile.|.
Acil bir şeyi hiçbir yoldan görmezsen seni telefonla arar (Twilio).|Calls your phone if you miss something urgent everywhere else (Twilio).
'da hesap aç; bir telefon numarası al (deneme hesabında kendi numaranı doğrulaman yeter).|: create an account and get a phone number (on a trial account, verifying your own number is enough).
Konsoldaki|From the console, enter the
ve|and
'ı aşağıya gir.|below.
Twilio numarasını ve seni arayacağı kendi numaranı + ile yaz; "Beni ara" ile dene.|Enter the Twilio number and your own number with +; test with "Call me".
Beni ara|Call me
Seni şimdi bir kez arar (günlük sınıra sayılır).|Calls you once now (counts toward the daily limit).
console.twilio.com'a gir.|Go to console.twilio.com.
Ana sayfada Account Info bölümü.|Account Info section on the home page.
Auth Token'ı göster ve kopyala.|Show and copy the Auth Token.
Bu bilgisayarda şifreli saklanır.|Stored encrypted on this computer.
Twilio numarası|Twilio number
Seni arayacağı numara|Number to call you on
Görmezsem kaç dakika sonra arasın|Call after how many minutes unseen
0: arama adımı yok.|0: no call step.
Aramada mesajın içeriğini de söylesin|Say the message content on the call
Telefonu başkası açabilir.|Someone else may pick up.
Günde en fazla arama|Max calls per day
Ücret ve yanlış alarm için üst sınır.|A cap for cost and false alarms.
Her arama Twilio hesabından ücretlendirilir.|Each call is charged to your Twilio account.
Hazır entegrasyonlar (Notion, GitHub, dosyalar…).|Ready-made integrations (Notion, GitHub, files…).
Hazır bağlantılar|Ready-made connections
Veri klasöründeki baglantilar/ kartları; anahtarı gir, kur.|Cards from baglantilar/ in the data folder; enter the key and install.
Kullanmak istediğin MCP sunucusunun başlatma komutunu bul (genelde|Find the start command of the MCP server you want (usually
Aşağıya her satıra bir sunucu yaz:|Write one server per line below:
Kaydedince bağlanır; araçlarını kendisi görür.|It connects when saved and finds the tools itself.
Anahtarı sunucunun kendi sitesi verir.|You get the key from the server's own site.
Ör. GitHub: Settings → Developer settings → Personal access tokens.|E.g. GitHub: Settings → Developer settings → Personal access tokens.
ad.DEĞİŞKEN=değer, ; ile ayır. Yalnız o sunucuya gider, şifreli saklanır.|name.VARIABLE=value, separated by ;. Sent only to that server, stored encrypted.
İzle|Watch
Her satıra sunucu.araç (salt okunur olmalı); yeni gelenleri kendisi görür.|One server.tool per line (must be read-only); it notices new items itself.
İzleme aralığı (dakika)|Watch interval (minutes)
Sunucular|Servers
Her satıra bir sunucu: ad: komut ya da ad: https://adres (en çok 10).|One server per line: name: command or name: https://address (up to 10).
Sunucu senin yetkinle çalışır; yalnız güvendiğin kaynaktan ekle.|Servers run with your permissions; only add ones you trust.
Tüm gizli anahtarlar tek yerde; değiştirmek için ilgili sayfaya gider.|All secret keys in one place; opens the related page to change them.
Model › Sağlayıcı ve anahtar|Model › Provider and key
Girilmedi|Not set
Ses › ElevenLabs|Voice › ElevenLabs
Düzenle|Edit
Kanallar › Telegram|Channels › Telegram
Kanallar › Discord|Channels › Discord
Kanallar › E-posta|Channels › Email
Kanallar › Takvim|Channels › Calendar
Kanallar › Telefon|Channels › Phone
Kanallar › MCP|Channels › MCP
Diğer sağlayıcılar|Other providers
Panelde ve masaüstü uygulamasında kullanabileceğin tuşlar.|Keys you can use in the panel and the desktop app.
Mesajı gönder|Send message
Mesajda yeni satır|New line in message
Açık pencereyi, menüyü ya da büyütülmüş görseli kapat|Close the open window, menu or enlarged image
Ayarlarda aramayı başlat (Esc aramayı temizler)|Start searching settings (Esc clears it)
Herhangi bir harf|Any letter
Arama sonuçlarında gezin|Move through search results
Masaüstü Seneschal penceresini göster ya da gizle|Show or hide the desktop Seneschal window
Masaüstü uygulaması|Desktop app
Konuş: dinler, susunca durur, sesli cevap verir|Talk: listens, stops when you go quiet, answers by voice
Boşluk|Space
Sohbet oturumlarının yönetimi.|Manage chat sessions.
Otomatik arşiv (gün)|Auto-archive (days)
Bu kadar gün dokunulmayan sohbet arşivlenir (0 = kapalı).|Chats untouched for this many days are archived (0 = off).
Arşivlenmiş oturumlar|Archived sessions
Arşivlenmiş sohbet yok.|No archived chats.
Seneschal, bu bilgisayarda yaşayan kişisel asistanın.|Seneschal, your personal assistant living on this computer.
Sürüm|Version
Güncelleme|Update
Yeni sürüm çıkınca burada görünür.|New versions appear here.
Güncel.|Up to date.
Denetle|Check
Güncellemeleri denetle|Check for updates
Günde bir GitHub'a bakar; senin hakkında bir şey gitmez.|Checks GitHub once a day; nothing about you is sent.
Terminali seviyorsan Seneschal-Terminal.cmd ya da npm run tui.|If you like the terminal: Seneschal-Terminal.cmd or npm run tui.
Olay adresi|Event address
Başka kaynaklardan gelenler (ör. telefon bildirimleri).|Events from other sources (e.g. phone notifications).
ChatGPT hesabı|ChatGPT account
Aboneliğinle bağlanır; kota aboneliğinle ortak.|Connects with your subscription and shares its quota.
GitHub hesabı|GitHub account
Copilot aboneliğinle bağlanır; kota aboneliğinle ortak.|Connects with your Copilot subscription and shares its quota.
Claude anahtarı|Claude key
OpenAI anahtarı|OpenAI key
Gemini anahtarı|Gemini key
Derin düşünme modeli|Deep thinking model
Kararlar ve konuşma için.|For decisions and conversation.
Hızlı bakış modeli|Quick look model
Gelen her şeye ilk bakış için.|For a first look at everything that comes in.
OpenAI sohbet modeli|OpenAI chat model
Seninle konuşma ve görseller (boş: gpt-5.5). Anahtarı kaydedince hesabındaki modeller listelenir.|Conversation and images (empty: gpt-5.5). Save the key to list your account's models.
OpenAI kodlama modeli|OpenAI coding model
Kodla ilgili sorularda kullanılır (boş: sohbet modeli).|Used for code questions (empty: chat model).
OpenAI arka plan modeli|OpenAI background model
Gemini sohbet modeli|Gemini chat model
Seninle konuşma ve görseller (boş: gemini-3.6-flash). Anahtarı kaydedince hesabındaki modeller listelenir.|Conversation and images (empty: gemini-3.6-flash). Save the key to list your account's models.
Gemini kodlama modeli|Gemini coding model
Gemini arka plan modeli|Gemini background model
ChatGPT sohbet modeli|ChatGPT chat model
Boş: gpt-6.2-sol.|Empty: gpt-6.2-sol.
ChatGPT kodlama modeli|ChatGPT coding model
Boş: sohbet modeli.|Empty: chat model.
ChatGPT arka plan modeli|ChatGPT background model
Copilot sohbet modeli|Copilot chat model
Boş: claude-sonnet-5.5.|Empty: claude-sonnet-5.5.
Copilot kodlama modeli|Copilot coding model
Copilot arka plan modeli|Copilot background model
Boş: gpt-4.1 (ek ücretli istek saymaz).|Empty: gpt-4.1 (doesn't count as a premium request).
Adı değişti|Name changed
Artık beklemiyor|No longer waiting
Ayar kilidi kaldırıldı|Settings lock removed
Bağlantılar onarılıyor…|Repairing connections…
Bağlantılar yeniden kuruldu|Connections restored
Beceri silindi|Skill deleted
Bir şey çıkmadı|Nothing came up
Boş bırakılamaz|Can't be empty
Devam etmek için SIFIRLA yaz|Type SIFIRLA to continue
Dosya okunamadı: geçerli bir JSON değil|Couldn't read the file: not valid JSON
Durduruldu|Stopped
Düzeltildi|Updated
Eklendi|Added
En fazla 4 görsel.|Up to 4 images.
Eski veri yedeğe taşındı|Old data moved to a backup
Etrafa bakıyor…|Looking around…
Geldi olarak işaretlendi|Marked as arrived
Görsel okunamadı.|Couldn't read the image.
Hafızama yazdım|Saved to memory
Kaldırıldı|Removed
Kaydedildi, bağlanıyor…|Saved, connecting…
Konuşarak yazmak için Ayarlar → Ses → ElevenLabs anahtarı gerekli|Dictation needs a key: Settings → Voice → ElevenLabs
Kopyalanamadı|Couldn't copy
Kopyalanamadı: tarayıcı panoya yazmaya izin vermedi.|Couldn't copy: the browser blocked clipboard access.
Kopyalandı|Copied
Kopyalandı. Yalnızca ekran tarifi paylaşılır, verin değil.|Copied. Only the screen's recipe is shared, not your data.
Kuruldu; bağlanıyor|Installed; connecting
Ne dediğini anlayamadım|I couldn't make out what you said
Ses duyulmadı|No sound heard
Ses modeli iniyor|Downloading the speech model
Ses tanıma başlatılamadı|Couldn't start speech recognition
Sesi açmak için bir kez tıkla|Click once to enable sound
Seviye güncellendi|Level updated
Silindi|Deleted
Sil|Delete
Silmek için SIL yaz|Type SIL to delete
Sıfırlandı; eski veri yedekte|Reset; old data is in the backup
Tamam|OK
Ward kuruldu|Ward installed
Yetki güncellendi|Permission updated
Zaten varsayılan|Already the default
İndirmek için AKTAR yaz|Type AKTAR to download
İçe aktarılacak yeni bir ayar yok|No new settings to import
Şifre en az 8 karakter olmalı|Password must be at least 8 characters
Şifreler aynı değil|Passwords don't match
Şu an durduracak bir şey yok|Nothing to stop right now
Account SID|Account SID
Auth Token|Auth Token
console.anthropic.com → “API Keys”.|console.anthropic.com → “API Keys”.
Arşive giden sohbet oturumlarının listesi.|List of archived chat sessions.
Gizli anahtar · maskeli|Secret key · masked
Hafızayı ve sohbetleri eski bir güne döndür.|Take memory and chats back to an earlier day.
Kıyafetini her sabah kendisi seçer.|It picks its own outfit every morning.
Okumayacağı sohbetler|Chats it won't read
QR ile bağla ya da cihaz bağlantısını kaldır.|Connect with a QR code or unlink the device.
Seçtiğin sohbetlerin mesajları ona hiç ulaşmaz.|Messages from the chats you pick never reach it.
WhatsApp bağlantısı|WhatsApp connection
Zümrüt|Emerald
Gül|Rose
Windows açılınca başlayacak|Will start with Windows
Otomatik başlatma kapandı|Autostart turned off
Şimdi adın geçmeyen 3-4 cümle söyle; ne olursa.|Now say 3-4 sentences without its name; anything works.
Engel kalktı|Unblocked
İşe yaradı|Useful
henüz düşünmedi|hasn't reflected yet
Aç|Open
Durdur|Stop
Wards'a kaydet|Save to Wards
Yap|Do it
sessiz not|quiet note
izin istiyor|asks permission
Kendine notlar|Notes to self
Senden cevap bekliyor|Waiting for your reply
az kaldı|almost due
az geçti|just passed
Yalnızca zamanı gelince hatırlar.|Only remembers when the time comes.
Hatırlatmalar|Reminders
Ne zaman|When
not|note
Hatırlatmayı sil|Delete reminder
Tekrar|Repeats
her gün|every day
her hafta|every week
her ay|every month
her yıl|every year
iki haftada bir|every two weeks
hafta içi her gün|every weekday
Hatırlatma bulunamadı|Reminder not found
Sekmeyi kapat|Close tab
Bir sayfa okudum|Read a page
Bir dosya okudum|Read a file
kodlama modu|coding mode
Susuyor.|Muted.
Susuyor|Muted
Gecikti|Overdue
· tekrarlayan|· recurring
Yer|Place
Not|Note
Konu|Topic
Yeni ad|New name
Gereksiz|Unnecessary
Daralt|Collapse
Bu bilgi unutulsun mu?|Forget this?
Mikrofon izni yok|No microphone permission
Geldi|Arrived
Bildirim|Notification
Takip etme|Stop following
Bekleme|Stop waiting
Belirsiz|Unclear
Onay metni|Confirmation text
Deneniyor…|Testing…
Bir ad yaz.|Type a name.
Sohbetten|From chat
Olaydan|From an event
Bir bilgiyi unuttu|Forgot something
Bir sayfa okudu|Read a page
Bir dosya okudu|Read a file
Sen reddettin|You rejected it
Engellendi|Blocked
Ertelendi|Postponed
1 saat sus|Mute for 1 hour
Sus 1 saat|Mute 1 hour
Etrafa bak|Look around
· tahmin|· estimate
Komut paleti|Command palette
Eylem|Action
Sabitlenenler|Pinned
Geri al|Undo
Sil…|Delete…
Yeni sohbet (Ctrl+Shift+O)|New chat (Ctrl+Shift+O)
Sohbetlerde ara…|Search chats…
Sohbetlerde ara|Search chats
Sabit|Pinned
Proje|Project
Sabitle|Pin
Yazanlar|People who wrote
Kodu kopyala|Copy code
Dinliyor…|Listening…
Engelle|Block
Sohbet ara…|Search chats…
Hata|Error
Kor|Ember
Deniz|Sea
Mor|Purple
Kan|Blood
Erkek|Male
listede yok|not in the list
· okumuyor|· not reading
· engelli|· blocked
bu bilgisayarda|on this computer
uygulama bildirimleri|app notifications
kendi kendine|on its own
· bota bir mesaj at ve sahiplen|· message the bot and claim it
(kendisi kurdu)|(installed by itself)
Veriler indirildi|Data downloaded
Ayar kilidi kuruldu|Settings lock set
Beceri silinsin mi?|Delete this skill?
Sormadan yapabilsin mi?|Allow without asking?
Beklenmeyen bir hata oldu|Something went wrong
Eşleşen bir şey yok.|No matches.
Eşleşen bir şey yok|No matches
Henüz bir adım yok.|No steps yet.
Tamamlandı|Done
İptal et|Cancel
Takvimi aç ›|Open calendar ›
Takvim yükleniyor…|Loading calendar…
Boş.|Empty.
Ward yükleniyor…|Loading ward…
Kayıtlı ✓|Saved ✓
Aç ›|Open ›
Paylaş|Share
Önizle|Preview
Henüz bir ward yok. İstediğin ekranı sohbette tarif et, o kursun.|No wards yet. Describe the screen you want in chat and it will build it.
Örnek bir ward iste|Ask for a sample ward
Kaydedilmemiş|Unsaved
Sohbette kurulan ama kaydedilmeyen ward'lar. Kaydetmezsen 7 gün sonra silinir.|Wards built in chat but not saved. They're deleted after 7 days unless you save them.
HENÜZ DOĞMADI|NOT BORN YET
Henüz bir adı yok.|It doesn't have a name yet.
Görünmez bir sağ kol, ikinci bir kişilik. Adını sen değil, kendisi koyacak.|An invisible right hand, a second self. It will choose its own name.
Adın ne olmalı?|What should your name be?
Ona bir şey yaz ya da hayatına akanları izlemesine izin ver.|Write something, or let it watch what flows into your life.
Eşleşen mesaj yok.|No matching messages.
Henüz sohbet yok.|No chats yet.
Gördüm|Seen
sesli söyledi|said aloud
sönüyor|fading
Ek ayrıntı yok.|No further details.
Yeterince yaşayınca kendi kendine hafızasını düzenler ve burada bir özet tutar.|Once it has lived long enough, it organizes its memory and keeps a summary here.
Şimdi|Now
Büyüt / küçült|Expand / shrink
Bilgisayardan sesli söyledi|Said it through the computer
Anıyı düzelt|Edit memory
Kaldır|Remove
Dün|Yesterday
Bu değişiklik için şifreni gir.|Enter your password for this change.
Kilit açılmadı; değişiklik yapılmadı.|Not unlocked; nothing was changed.
Şu an durdurulamıyor|Can't be stopped right now
Bu sürümde durdurma yok|Stopping isn't available in this version
Hafızama baktım|Checked my memory
Hafızamı düzelttim|Corrected my memory
Bir şeyi unuttum|Forgot something
Bir klasöre baktım|Looked in a folder
Bir dosyayı yerleştirdim|Filed a file
Bilgisayarda komut çalıştırdım|Ran a command on the computer
Sisteme baktım|Checked the system
Gündeme ekledim|Added to the agenda
Gündemi güncelledim|Updated the agenda
Kendime not bıraktım|Left myself a note
Sana yazdım|Wrote to you
Birine mesaj taslağı|Message draft
E-posta taslağı|Email draft
Kararını uyguladım|Applied your decision
Bir ders çıkardım|Learned a lesson
Adını kaydettim|Saved your name
Adımı koydum|Chose my name
Ekranına baktım|Looked at your screen
olmadı|failed
Düşünüyor…|Thinking…
görsel|image
Yazıyor…|Writing…
Aklından geçiyor…|Thinking to itself…
Model bağlı değil|Model not connected
henüz doğmadı|not born yet
Tüm gün|All day
gündem|agenda
hatırlatma|reminder
Gündem kalemi|Agenda item
Gündem kalemi (gecikmiş)|Agenda item (overdue)
Seneschal'ın hatırlatması|Seneschal's reminder
Açıklama|Description
İptal edildi|Cancelled
Başlık|Title
Bitiş|End
Bu ward silinmiş.|This ward was deleted.
Paylaşılan ward ·|Shared ward ·
Olmadı|Failed
Ward'ı yeniden adlandır|Rename ward
Yalnızca adı değişir; ekranın içeriği ve verin aynı kalır.|Only the name changes; the screen and your data stay the same.
Yalnızca ekranın kendisi silinir; takvimine, gündemine ve diğer verilerine dokunulmaz. Geri alınamaz.|Only the screen is deleted; your calendar, agenda and other data aren't touched. This can't be undone.
Bana bugünkü takvimimi ve açık gündem kalemlerimi gösteren bir ward kur.|Build me a ward that shows today's calendar and my open agenda items.
(görsel)|(image)
kişiye haber|person notified
Henüz aklından bir şey geçmedi.|Nothing on its mind yet.
Henüz bir şey görmedi. Dosya, e-posta ve takvim gibi kaynakları Ayarlar'dan bağlarsan gördükleri buraya akar.|It hasn't seen anything yet. Connect sources like files, email and calendar in Settings and they'll flow in here.
Henüz bir şey yapmadı. Bir iş yaptığında ya da senden izin istediğinde burada kayıtlı durur.|It hasn't done anything yet. Whatever it does or asks permission for is logged here.
Hafıza boş. Ona bir şey anlattıkça ya da kendisi fark ettikçe buraya yazılır.|Memory is empty. It fills up as you tell it things or it notices them.
Görsel|Image
Hatırlanamadı|Couldn't remember it
Bu sürümde "bunu hatırla" yok|"Remember this" isn't available in this version
Konuşabilir|It can talk
Yarın sabaha kadar|Until tomorrow morning
Süresiz|Indefinitely
Telegram bağlandı|Telegram connected
Bu arada başka biri yazdı; yeni isteği kontrol et|Someone else wrote meanwhile; check the new request
Ses çalınamadı|Couldn't play the audio
kod bloğu|code block
bağlantı|link
Yanıtları sesli okuyacak|Replies will be read aloud
Sesli okuma kapalı|Reading aloud is off
Mikrofon bulunamadı|No microphone found
Mikrofon açılamadı|Couldn't open the microphone
Tarayıcı kapalı. Yukarıya bir adres yaz.|Browser is closed. Type an address above.
Akış verisi okunamadı|Couldn't read the stream
Bağlantı koptu|Connection lost
Yükleniyor…|Loading…
Sözler (biri bir şey göndereceğini, yapacağını söyledi)|Promises (someone said they'd send or do something)
Fark ettiği düzenler (geçmişten kendisi öğrendi)|Patterns it noticed (learned from the past)
Son 30 gün|Last 30 days
Bu bağı sil|Delete this link
Bu kimlik bu kişi değil|This account isn't this person
düzen bitti|pattern ended
Bu düzeni takip etmesin mi?|Stop following this pattern?
Bir daha bu düzeni öğrenmeye çalışmaz.|It won't try to learn this pattern again.
Bu kaydı sil?|Delete this record?
Bütün bilgileri, kimlikleri ve bağlarıyla birlikte silinir.|All its facts, accounts and links are deleted too.
Hangisiyle aynı kişi?|Same person as whom?
Adını yaz; ikisi tek kayıtta birleşir (adları, kimlikleri, bilgileri ve bağları).|Type the name; the two merge into one record (names, accounts, facts and links).
Birden fazla kayıt eşleşti; tam adını yaz.|Several records match; type the full name.
Böyle bir kayıt yok.|No such record.
Geri alınabilir mi:|Can it be undone:
Şimdi değil|Not now
Sıradaki bir niyetim var.|I have something planned next.
İndirilenler|Downloads
Masaüstü|Desktop
Müzik|Music
Bu adresi aç ve kodu gir:|Open this address and enter the code:
Ollama kurulu değilse ollama.com adresinden kur.|If Ollama isn't installed, get it from ollama.com.
Yeniden doğ (sıfırla)|Be reborn (reset)
Adını kendisi koyacak.|It will choose its own name.
Yeniden doğ|Be reborn
Devam etmek için|To continue, type
Yedekle ve yeniden doğ|Back up and be reborn
Model sağlayıcısı|Model provider
Kodlama aracı|Coding tool
Kurulu değil|Not installed
ör. Atlas|e.g. Atlas
İlk sorusunu hazırlıyor|Preparing its first question
Cevabını yaz…|Write your answer…
Cevabın|Your answer
ChatGPT aboneliğinle giriş yaparsın.|Sign in with your ChatGPT subscription.
GitHub Copilot aboneliğinle giriş yaparsın.|Sign in with your GitHub Copilot subscription.
aistudio.google.com adresinden ücretsiz.|Free from aistudio.google.com.
Seneschal doğuyor|Seneschal is being born
Giriş olmadı.|Sign-in failed.
Önce anahtarı yapıştır.|Paste the key first.
Model yanıt vermedi.|The model didn't respond.
Model yanıt vermedi|The model didn't respond
Seneschal’a ulaşılamadı.|Couldn't reach Seneschal.
Şu an düşünemiyor; model yanıt vermiyor ya da bağlantı kopuk.|It can't think right now; the model isn't responding or the connection is down.
Henüz bir yanıt gelmedi.|No reply yet.
Gönderiliyor…|Sending…
Sen söyledin|You said it
Çıkarım|Inference
Kendine not aldı|Took a note
Hafızasına yazdı|Wrote to memory
Bir anıyı düzeltti|Corrected a memory
Hafızasına baktı|Checked its memory
Komut çalıştırdı|Ran a command
İnternette aradı|Searched the web
Bir klasöre baktı|Looked in a folder
Bir dosyayı yerleştirdi|Filed a file
Gündeme ekledi|Added to the agenda
Gündemi güncelledi|Updated the agenda
Birine mesaj hazırladı|Drafted a message
E-posta hazırladı|Drafted an email
İzin bekliyor|Awaiting permission
Gölgede kaldı|Stayed in shadow
Yapamadı|Couldn't do it
gölgede|in shadow
Tümünü gör →|See all →
Kullanım|Usage
Bağlanıyor…|Connecting…
Kayıt durdu|Recording stopped
Kullanım ve sınırlar|Usage and limits
Tarayıcıyı aç|Open browser
Model ayarı|Model settings
Sınırlar ilk cevaptan sonra görünür.|Limits appear after the first reply.
Plan sınırı yok; kullandıkça ödenir.|No plan limit; pay as you go.
Bağlam penceresi|Context window
En çok|Max
Kırpılan|Trimmed
Ollama hesabı|Ollama account
Nereye gidelim ya da ne yapalım?|Where to, or what shall we do?
Sonuçlar|Results
Yarın sabaha kadar sus|Mute until tomorrow morning
Diğerleri|Others
Arşiv|Archive
Sohbet listesi görünümü|Chat list view
Sohbet adı|Chat name
Sohbet menüsü|Chat menu
şimdi|now
Projenin adını değiştir…|Rename project…
Projeye taşı|Move to project
Taşındı|Moved
Projeden çıktı|Removed from project
Projenin adını değiştir|Rename project
Proje adı|Project name
Sabitlemeyi kaldır|Unpin
Projeye taşı…|Move to project…
Arşivden çıkar|Unarchive
Arşivle|Archive
Geri alındı|Undone
Arşivlendi|Archived
Markdown olarak dışa aktar|Export as Markdown
Sırala|Sort
Son güncellenen|Last updated
Oluşturulma|Created
Önizleme|Preview
Arşivlileri göster|Show archived
Arşivden çıkarıldı|Unarchived
Kendine yazdığı beceriler|Skills it wrote
Betiği gör|View script
Yeniden bağlan|Reconnect
Özel|Custom
Eşleşen sohbet yok.|No matching chats.
Sohbetler yükleniyor…|Loading chats…
Son yazışma|Last message
Cihaz bağlantısını kaldır|Unlink device
Çıkış yap|Sign out
Son 30 günde bildirimlerine verdiğin tepkiler:|Your reactions to its notifications in the last 30 days:
işe yaradı,|useful,
Şimdi eşitle|Sync now
npx -y paket-adı|npx -y package-name
ad: komut argümanlar|name: command arguments
Şifreyi değiştir|Change password
Eşleşen ayar yok.|No matching settings.
Adını öğret|Teach the wake word
İstediğin renk|Any color
Kullanım ücretli: Billing'den kredi yükle.|Usage is paid: add credit under Billing.
Anahtar bir kez gösterilir; hemen kopyala.|The key is shown once; copy it right away.
ChatGPT aboneliği bunun yerine geçmez; onun için sağlayıcıda ChatGPT'yi seç.|A ChatGPT subscription doesn't cover this; for that, choose ChatGPT as the provider.
aistudio.google.com'a Google hesabınla gir.|Sign in to aistudio.google.com with your Google account.
Ücretsiz kullanım hakkı vardır.|Includes a free tier.
(.env dosyasında tanımlı)|(set in the .env file)
Google Hesabı → Güvenlik → 2 Adımlı Doğrulama açıkken "Uygulama şifreleri"nden bir şifre oluştur.|Google Account → Security → with 2-Step Verification on, create one under "App passwords".
Microsoft hesabında IMAP açık olmalı; iki adımlı doğrulama varsa uygulama şifresi kullan.|IMAP must be on in your Microsoft account; with two-step verification, use an app password.
Yandex Mail ayarlarından IMAP erişimini ve uygulama şifresini aç.|Turn on IMAP access and an app password in Yandex Mail settings.
appleid.apple.com → Uygulamaya özel parolalar.|appleid.apple.com → App-specific passwords.
Kıyafet ve tılsım|Outfit and charm
Tılsım rengi|Charm color
Seçtiğin kıyafet|Your chosen outfit
Altın|Gold
Kadın|Female
Henüz bir şey seçmedi.|It hasn't picked anything yet.
Bugün sen giydirdin.|You dressed it today.
Önizleme: henüz kaydetmedin.|Preview: not saved yet.
Son 7 günde kapıya takılan bir şey olmadı.|Nothing was held at the gate in the last 7 days.
Yabancı|Stranger
Tanıdık|Acquaintance
Yakın|Close
QR kodu hazırlanıyor (ilk seferde 10-20 saniye sürebilir)…|Preparing the QR code (may take 10-20 seconds the first time)…
Europe/Istanbul (Türkiye)|Europe/Istanbul (Türkiye)
ChatGPT aboneliğin|Your ChatGPT subscription
Copilot aboneliğin|Your Copilot subscription
giriş yok|not signed in
anahtarı yok|no key
Sıfırlamadan önce|Before a reset
Henüz yedek yok.|No backups yet.
düzenle|edit
Ctrl + Alt + Boşluk|Ctrl + Alt + Space
daha kısa yaz|write shorter
okunamıyor|unreadable
kapalı|off
Ses kodu girilmeden ElevenLabs sesi kullanılmaz; şimdilik tarayıcı sesi çalar.|Without a voice ID the ElevenLabs voice isn't used; the browser voice plays for now.
Adını birkaç kez söylersin; seni nasıl duyduğunu öğrenir.|Say its name a few times; it learns how you sound.
bağlanıyor…|connecting…
Ayar, yetki, dışa aktarma ve silme şifre ister.|Settings, permissions, export and deletion ask for the password.
Yeni değer|New value
Model bağlantısı tamam|Model connection OK
Ayarlar indirildi (anahtarlar ve şifreler dahil değil)|Settings downloaded (keys and passwords not included)
Sunucu varsayılanları vermedi|The server didn't return defaults
Bağlantı tamam|Connection OK
İzin bu bilgisayardan silinir.|The permission is removed from this computer.
WhatsApp bağlantısı kaldırılsın mı?|Unlink WhatsApp?
Bu bilgisayarın WhatsApp cihaz bağlantısı kapanır. Tekrar bağlamak için QR kodu yeniden okutman gerekir.|This computer is unlinked from WhatsApp. To reconnect, you'll scan the QR code again.
Eşitlenemedi|Sync failed
Arıyorum…|Calling…
Merhaba, artık bu sesle konuşacağım.|Hello, I'll speak with this voice from now on.
Şifreli olarak indirildi|Downloaded, encrypted
Her şey silinsin mi?|Delete everything?
Hafıza, konuşmalar ve bütün yedekler silinir.|Memory, conversations and all backups are deleted.
Ayarlar ve bağlantılar kalır.|Settings and connections stay.
Kalıcı sil|Delete permanently
Şu anki şifre|Current password
Yeni şifre|New password
Yeni şifre (tekrar)|New password (again)
Şifre değişti|Password changed
Ayar kilidi kaldırılsın mı?|Remove the settings lock?
Onaylamak için şifreni gir.|Enter your password to confirm.
Şifre|Password
Kayıtlı anahtar bu bilgisayardan silinir; ilgili özellik yeni bir anahtar girene kadar çalışmaz.|The saved key is deleted from this computer; the feature won't work until you enter a new one.
Bugün ne giymek istersin? Kendin seç.|What would you like to wear today? You choose.
adım|step
Yeni bir şey öğrenmedi; zaten tanıyordu|Nothing new learned; it already knew you
Bu işlemi bundan sonra sana sormadan yapacak. Dilediğin zaman geri alabilirsin.|From now on it will do this without asking. You can undo this anytime.
İzin ver|Allow
bir tam sayı|a whole number
Geçersiz istek|Invalid request
Bu işlem için yetkin yok|You don't have permission for this
Bulunamadı|Not found
Çakışma: aynı şey başka yerden değişmiş olabilir|Conflict: it may have been changed elsewhere
Gönderilen veri çok büyük|The data sent is too large
Çok sık denendi, biraz bekle|Too many tries, wait a bit
Ses tanıma servisine ulaşılamadı|Couldn't reach the speech recognition service
Ses tanıma durdu|Speech recognition stopped
Seneschal kapalı|Seneschal is off
Ekran çizilemedi|Couldn't draw the screen
`;
  const D = root.Dil;
  const en = D.SOZLUK.en;
  for (const s of SATIRLAR.split('\n')) { const i = s.indexOf('|'); if (i > 0 && !(s.slice(0, i) in en)) en[s.slice(0, i)] = s.slice(i + 1); }

  const c = (s) => D.ceviri(s);
  D.KALIPLAR.en = [
    [/^(bugün|yarın)( \d\d:\d\d)?$/, (_, g, s) => `${g === 'bugün' ? 'today' : 'tomorrow'}${s || ''}`],
    [/^(Bugün|Yarın|Dün) · (.+)$/, (_, g, m) => `${{ Bugün: 'Today', Yarın: 'Tomorrow', Dün: 'Yesterday' }[g]} · ${m}`],
    [/^Eklendi: (.+)$/, (_, m) => `Added: ${m}`],
    [/^Hazır · (.+)$/, (_, m) => `Ready · ${m}`],
    [/^Çalışıyor · (.+)$/, (_, m) => `Running · ${m}`],
    [/^Giriş yapıldı(?: · (.+))?\.$/, (_, m) => `Signed in${m ? ` · ${m}` : ''}.`],
    [/^Bağlı · (.+)$/, (_, m) => `Connected · ${m}`],
    [/^Sen yokken (\d+) şey gördüm\.$/, (_, n) => `I saw ${n} thing${n === '1' ? '' : 's'} while you were away.`],
    [/^(\d+) kararın bekliyor\.$/, (_, n) => `${n} decision${n === '1' ? ' is' : 's are'} waiting for you.`],
    [/^Sen yokken (\d+) şey gördüm, (\d+) kararın bekliyor\.$/, (_, g, n) => `I saw ${g} thing${g === '1' ? '' : 's'} while you were away; ${n} decision${n === '1' ? ' is' : 's are'} waiting for you.`],
    [/^Sıradaki (\d+) niyetim var\.$/, (_, n) => `I have ${n} things coming up.`],
    [/^(\d+) (dk|sa|gün)$/, (_, n, b) => (b === 'dk' ? `${n} min` : b === 'sa' ? `${n} h` : `${n} day${n === '1' ? '' : 's'}`)],
    [/^Hafıza ve sohbetler o ana döner\. Şu anki hali de yedeklenir\.\s*Ayarlar ve yetkiler değişmez\.$/, () => 'Memory and chats return to that point. The current state is backed up too.\nSettings and permissions stay the same.'],
    [/^Hafıza, konuşmalar ve bütün yedekler silinir\.\s*Ayarlar ve bağlantılar kalır\.$/, () => 'Memory, conversations and all backups are deleted.\nSettings and connections stay.'],
    [/^İzin bekliyor: (.+)$/, (_, m) => `Waiting for permission: ${m}`],
    [/^%(\d+)$/, (_, n) => `${n}%`],
    [/^Son düşünce: (.+) token \/ (.+)$/, (_, a, b) => `Last thought: ${a} tokens / ${b}`],
    [/^(.+)['’](?:y?[ea]) yaz…$/, (_, ad) => `Write to ${ad}…`],
    [/^(.+) alt sayfalarını (daralt|genişlet)$/, (_, a, b) => `${b === 'daralt' ? 'Collapse' : 'Expand'} ${c(a)}`],
    [/^(Model|Sohbet|Görünüm|Ses|Kanallar) ›$/, (_, a) => `${c(a)} ›`],
    [/^(.+) yedeğini geri yükle$/, (_, z) => `Restore the ${z} backup`],
    [/^(.+) yedeğine dönülsün mü\?$/, (_, z) => `Restore the ${z} backup?`],
    [/^önem (\d+)\/10$/, (_, n) => `importance ${n}/10`],
    [/^(\S+) · kayıt (\d+)$/, (_, a, n) => `${a} · record ${n}`],
    [/^(\S+) · son 30 günde önerilerine (\d+) doğru, (\d+) hayır dedin$/, (_, a, d, h) => `${a} · last 30 days: you said yes to ${d}, no to ${h}`],
    [/^son düşünme (.+)$/, (_, z) => `last thought ${z}`],
    [/^(\d+) günde anıldı · son görülme (?:(bugün|dün)|(\d+) gün önce) · (.+)$/, (_, n, g, k, y) => `mentioned on ${n} day${n === '1' ? '' : 's'} · last seen ${g ? c(g) : `${k} days ago`} · ${({ Sohbetten: 'from chat', Çıkarım: 'inferred', Sistem: 'system' })[y] || y}`],
    [/^Canlılık %(\d+)$/, (_, n) => `Vividness ${n}%`],
    [/^(.+) \(bu tarayıcının bölgesi\)$/, (_, b) => `${b} (this browser's region)`],
    [/^(.+) · (bulut modeli|yerel model|giriş yapıldı|giriş gerekli|anahtar gerekli|anahtar kayıtlı)$/, (_, a, b) => `${c(a)} · ${c(b)}`],
    [/^(.+): (ekle|düzenle)$/, (_, a, b) => `${c(a)}: ${b === 'ekle' ? 'add' : 'edit'}`],
    [/^Her satıra bir klasör\. Boş bırakılırsa İndirilenler, Masaüstü ve Belgeler\.(?: Şu an: (.+))?$/, (_, k) => `One folder per line. If empty: Downloads, Desktop and Documents.${k ? ` Now: ${k}` : ''}`],
    [/^Discord, Teams, tarayıcı gibi uygulamaların bildirimlerini görür; ne anlama geldiğine kendisi karar verir\. Bildirim metni düşünmesi için modele gider\.(?: Şu an: (.+))?$/, (_, d) => `Sees notifications from apps like Discord, Teams and browsers, and decides what they mean. The text goes to the model.${d ? ` Now: ${({ açık: 'on', kapalı: 'off' })[d] || d}` : ''}`],
    [/^(.+) \(\.env dosyasında tanımlı\)$/, (_, a) => `${c(a)} (set in the .env file)`],
    [/^Senin sesinden (\d+) biçim öğrendi\.$/, (_, n) => `Learned ${n} sample${n === '1' ? '' : 's'} of your voice.`],
    [/^Tarayıcıda açtı: (.+)$/, (_, a) => `Opened in browser: ${a}`],
    [/^Sana bir ekran kurdu: (.+)$/, (_, a) => `Built you a screen: ${a}`],
    [/^Komut çalıştırdı: (.+)$/, (_, a) => `Ran a command: ${a}`],
    [/^(.+)['’](?:y?[ea]) mesaj: (.+)$/s, (_, a, b) => `Message to ${a}: ${b}`],
    [/^(.+) seçti \((.+?)\): (.+)$/s, (_, a, z, b) => `${a} chose (${z}): ${b}`],
    [/^her ((?:paz|pzt|sal|çar|per|cum|cmt)(?:, (?:paz|pzt|sal|çar|per|cum|cmt))*)$/, (_, g) => `every ${g.split(', ').map((x) => ({ paz: 'Sun', pzt: 'Mon', sal: 'Tue', 'çar': 'Wed', per: 'Thu', cum: 'Fri', cmt: 'Sat' }[x])).join(', ')}`],
    [/^(.+) · (?:(\d+) gün|(\d+) saat(?: (\d+) dakika)?|(\d+) dakika) sonra$/, (_, a, g, s, d, k) => `${a} · in ${g ? `${g} day${g === '1' ? '' : 's'}` : s ? `${s} h${d ? ` ${d} min` : ''}` : `${k} min`}`],
    [/^(\d+) (saat|gün) (kaldı|geçti)$/, (_, n, b, k) => `${n} ${b === 'gün' ? `day${n === '1' ? '' : 's'}` : 'h'} ${k === 'kaldı' ? 'left' : 'ago'}`],
    [/^(.+) · (.+) doğdu$/, (_, a, z) => `${a} · born ${z}`],
  ];
})(typeof window !== 'undefined' ? window : globalThis);
