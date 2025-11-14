🌊 Peta Sungai Interaktif Jabodetabek

by Lorenzo Calvin – RiverApp

🔍 Deskripsi Proyek

Aplikasi ini adalah peta interaktif berbasis Leaflet.js yang menampilkan jaringan sungai dan batas administratif kabupaten/kota di wilayah Jabodetabekjur. Proyek ini gue bangun sebagai portofolio pribadi untuk nunjukin gimana data geospasial bisa dipakai buat memahami kondisi lingkungan secara lebih jelas dan real-time.

Di dalamnya, pengguna bisa:

Nge-zoom dan navigasi peta secara fleksibel
Cari sungai berdasarkan nama
Lihat highlight sungai yang dipilih
Tampilkan batas kabupaten/kota lengkap dengan auto-zoom dan overlay
Baca deskripsi sungai dari Wikipedia langsung di panel kanan
Kontrol layer seperti sungai dan wilayah administratif
Project ini bertujuan jadi base awal untuk eksperimen pemetaan lingkungan di tingkat lokal.

🧠 Tujuan & Konteks

Gue bikin RiverApp sebagai langkah awal buat bangun portfolio teknis di bidang data geospasial dan pengembangan aplikasi berbasis web. Fokusnya sederhana: bikin alat yang informatif, responsif, dan bisa dipakai buat memahami masalah hidrologi perkotaan kayak banjir, aliran sungai, dan keterkaitan wilayah.
Gue kombinasikan pemetaan, desain antarmuka, dan manajemen data geospasial supaya hasil akhirnya tetap ringan dipakai tapi tetap informatif.

🧱 Tools yang Gue Pakai

Leaflet.js – inti peta interaktif
Turf.js – operasi geospasial ringan di sisi client
GeoJSON – format data dasar sungai dan kab/kota
HTML, CSS, JavaScript – tampilan + logika interaksi
QGIS – preprocessing data sungai dan batas wilayah
Git & GitHub – versioning, dokumentasi, deployment via GitHub Pages

📁 Struktur Proyek
river-app/
├── index.html                 # Tampilan utama
├── style.css                  # Styling responsif
├── main.js                    # Logika interaktif
├── river.geojson              # Data geometri sungai
├── IDN_adm_2_kabkota.json     # Data batas kabupaten/kota
└── README.md                  # Dokumen proyek

⚙️ Fitur Utama

Pencarian Sungai
Cari nama sungai
Auto-zoom dan highlight sungai
Layer Wilayah Administratif
Toggle kab/kota
Overlay abu tipis saat dipilih
Auto-zoom ke wilayah
Panel Informasi
Tampil di sisi kanan
Isi deskripsi dari Wikipedia
Muncul hanya kalau objek dipilih
Interaksi Tambahan
Hover sungai: tampilkan nama
Tampilan tetap natural, bukan dark mode
Desain responsif buat desktop dan mobile

🛠️ Status Proyek

Saat ini fitur dasar dan tampilan utama sudah stabil.
Pekerjaan selanjutnya difokuskan ke:

Modernisasi tampilan UI
Animasi panel dan lebih banyak komponen interaktif
Penyesuaian UI untuk mobile
Persiapan porting ke aplikasi Android (WebView)
Beberapa jalur sungai di river.geojson masih belum tersambung sepenuhnya. Perbaikan akan dilakukan bertahap via QGIS atau penggabungan geometri menggunakan linemerge (Geopandas).

🌐 Demo

Link versi live (GitHub Pages):
🔗 https://lrnz7.github.io/river-app/

📜 Lisensi
Data dan logika aplikasi tidak untuk penggunaan bebas tanpa izin.
Jika ada kebutuhan modifikasi atau penggunaan lebih lanjut, silakan hubungi langsung.

© Lorenzo Calvin – RiverApp (2025)

📞 Kontak
Email: lorenzocalvin7@gmail.com
Domisili: Depok, Indonesia
Program Studi Sistem Informasi, Universitas Indraprasta PGRI Jakarta

💡 Catatan

Aplikasi ini terus gue kembangin sebagai fondasi untuk sistem pemetaan lingkungan yang lebih matang. Harapannya nanti bisa dikembangkan jadi alat yang bermanfaat buat instansi terkait, akademisi, atau masyarakat umum yang peduli soal tata kota dan lingkungan.

