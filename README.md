# Senopati IRS Planner

Aplikasi penyusun jadwal kuliah berbasis Next.js. Aplikasi dapat mengimpor jadwal dari Excel, membuat kombinasi jadwal otomatis, menyusun jadwal secara manual, menyimpan beberapa jadwal, dan mencetak timetable beserta rincian kelas.

Data disimpan dalam database SQLite lokal sehingga tidak hilang ketika server `npm run dev` dimatikan.

## Fitur utama

- Import jadwal kuliah dari file `.xlsx` atau `.xls`.
- Konfigurasi semester dan kategori mata kuliah Wajib, Atas, dan Ngulang.
- Generator jadwal otomatis tanpa bentrok.
- Penyusunan jadwal manual dengan live timetable.
- Penyimpanan beberapa jadwal dengan nama dan nama penyimpan.
- Load jadwal tersimpan untuk diedit kembali.
- Print timetable dan tabel rincian kelas.
- Database SQLite lokal yang tetap tersimpan setelah aplikasi dimatikan.

## Persyaratan

Siapkan perangkat berikut:

- Node.js versi 20.9 atau lebih baru. Node.js 20 LTS atau 22 LTS direkomendasikan.
- npm, sudah disertakan bersama Node.js.
- Git.
- Browser modern seperti Brave, Chrome, Edge, atau Firefox.

Periksa instalasi:

```bash
node --version
npm --version
git --version
```

## Instalasi di Windows

### 1. Instal Node.js dan Git

Gunakan installer dari situs resmi Node.js dan Git, atau jalankan Windows Terminal/PowerShell sebagai Administrator:

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Git.Git -e
```

Tutup dan buka kembali PowerShell setelah instalasi selesai.

### 2. Clone dan instal aplikasi

```powershell
git clone https://github.com/Athayaaa/senopati-irsplanner.git
cd senopati-irsplanner
npm ci
```

### 3. Jalankan aplikasi di port 3001

```powershell
npm run dev -- -p 3001
```

Buka [http://localhost:3001](http://localhost:3001) di browser.

Jangan menutup jendela PowerShell selama aplikasi digunakan. Tekan `Ctrl+C` untuk menghentikan server.

## Instalasi di Ubuntu

### 1. Instal Git dan Node.js

Instal Git dan utilitas dasar:

```bash
sudo apt update
sudo apt install -y git curl
```

Instal Node.js LTS melalui NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 2. Clone dan instal aplikasi

```bash
git clone https://github.com/Athayaaa/senopati-irsplanner.git
cd senopati-irsplanner
npm ci
```

### 3. Jalankan aplikasi di port 3001

```bash
npm run dev -- -p 3001
```

Buka [http://localhost:3001](http://localhost:3001) di browser. Tekan `Ctrl+C` untuk menghentikan server.

> Jangan menjalankan `npm install` atau `npm run dev` menggunakan `sudo`. Pastikan folder proyek dimiliki oleh pengguna yang sedang login.

## Konfigurasi awal aplikasi

Setelah aplikasi terbuka:

1. Buka menu **Import Data**, lalu pilih file jadwal Excel.
2. Periksa hasil pembacaan dan tekan **Import Data**.
3. Buka **Konfigurasi Semester**.
4. Isi semester dan target SKS.
5. Pilih mata kuliah Wajib, Atas, dan Ngulang sesuai rencana IRS.
6. Gunakan **Buat Jadwal** untuk membuat kombinasi otomatis atau **Susun Manual** untuk memilih kelas sendiri.
7. Simpan jadwal menggunakan nama jadwal dan nama penyimpan.
8. Buka **Jadwal Saya** untuk load, edit, hapus, atau print jadwal.

Mata kuliah kategori Atas dan Ngulang bersifat opsional. Hanya mata kuliah Wajib yang harus memiliki kelas sebelum jadwal manual dapat disimpan.

## Database dan penyimpanan data

Database dibuat otomatis saat aplikasi pertama kali dijalankan:

```text
.data/senopati-irsplanner.db
```

Folder `.data` sengaja tidak dikirim ke GitHub agar data setiap laptop tetap terpisah. Data tetap tersedia setelah `npm run dev` dihentikan atau laptop direstart.

Jika sebelumnya menggunakan data browser di `localhost:3001`, buka aplikasi sekali melalui alamat yang sama dan browser/profil yang sama. Aplikasi akan memigrasikan data lama ke database.

### Backup database di Windows

Hentikan aplikasi terlebih dahulu, kemudian jalankan:

```powershell
New-Item -ItemType Directory -Force backup
Copy-Item .data\senopati-irsplanner.db backup\senopati-irsplanner.db
```

### Backup database di Ubuntu

Hentikan aplikasi terlebih dahulu, kemudian jalankan:

```bash
mkdir -p backup
cp .data/senopati-irsplanner.db backup/senopati-irsplanner.db
```

Untuk restore, hentikan aplikasi lalu salin file backup kembali ke folder `.data`.

## Menjalankan mode production

Mode production lebih stabil untuk penggunaan rutin:

```bash
npm run build
npm run start -- -p 3001
```

Buka [http://localhost:3001](http://localhost:3001). Jalankan kembali perintah `npm run start -- -p 3001` setelah laptop direstart.

## Diakses dari laptop lain dalam jaringan

Jalankan server agar menerima koneksi dari jaringan lokal:

```bash
npm run dev -- -H 0.0.0.0 -p 3001
```

Cari alamat IP laptop server:

- Windows: `ipconfig`
- Ubuntu: `hostname -I`

Kemudian buka `http://ALAMAT-IP:3001` dari perangkat lain, contohnya `http://192.168.1.10:3001`.

Jika koneksi diblokir, izinkan TCP port 3001 pada firewall. Untuk Ubuntu dengan UFW:

```bash
sudo ufw allow 3001/tcp
```

Untuk Windows, jalankan PowerShell sebagai Administrator:

```powershell
New-NetFirewallRule -DisplayName "Senopati IRS Planner" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow
```

Jangan membuka port 3001 langsung ke internet tanpa autentikasi dan pengamanan tambahan.

## Memperbarui aplikasi

Hentikan server, lalu jalankan dari folder proyek:

```bash
git pull origin main
npm ci
npm run dev -- -p 3001
```

File database di folder `.data` tidak akan terhapus saat `git pull`.

## Pemeriksaan kode

```bash
npm run lint
npm run typecheck
npm run build
```

## Troubleshooting

### Port 3001 sudah digunakan di Windows

```powershell
netstat -ano | findstr :3001
taskkill /PID NOMOR_PID /F
```

Ganti `NOMOR_PID` dengan PID yang ditampilkan oleh `netstat`.

### Port 3001 sudah digunakan di Ubuntu

```bash
ss -ltnp | grep :3001
kill NOMOR_PID
```

### Data tidak muncul

- Pastikan aplikasi dibuka melalui `http://localhost:3001`.
- Pastikan folder `.data` dan file database tidak dihapus.
- Jika baru migrasi dari penyimpanan browser, gunakan browser dan profil yang sebelumnya dipakai.
- Periksa izin folder proyek di Ubuntu dengan `ls -la .data`.

Jika kepemilikan folder salah di Ubuntu:

```bash
sudo chown -R "$USER":"$USER" .data
```

### Instalasi dependency bermasalah

Pastikan versi Node.js memenuhi persyaratan, kemudian jalankan kembali:

```bash
npm ci
```

## Teknologi

- Next.js 16
- React 19
- TypeScript
- SQLite/libSQL
- SheetJS untuk membaca Excel

## Referensi instalasi

- [Persyaratan sistem Next.js](https://nextjs.org/docs/app/getting-started/installation)
- [Dokumentasi Windows Package Manager](https://learn.microsoft.com/windows/package-manager/winget/)
- [Distribusi Node.js untuk Ubuntu/Debian dari NodeSource](https://github.com/nodesource/distributions)
