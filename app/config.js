// ============================================================
//  KONFIGURASI
// ============================================================

// Base URL backend monitoring-dashboard-ditsama-be (termasuk prefix /api), diatur lewat .env
export const API_URL = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// Daftar program monitoring. `key` dipakai di URL dashboard, `api` = nilai enum di backend.
// fullName & desc tampil sebagai judul + kartu "Tentang program" di dashboard.
export const PROGRAMS = [
  { key: "SIAP",          api: "siap_itb",           label: "SIAP ITB",
    fullName: "Sekolah Intensif Akademik Pra-ITB",
    desc: "Sekolah Intensif Akademik Pra-ITB (SIAP ITB) 2026 merupakan program pembelajaran intensif yang diselenggarakan oleh Direktorat Persiapan Bersama Institut Teknologi Bandung (ITB) sebagai bagian dari upaya mempersiapkan siswa dan juga mahasiswa baru mengenal proses pembelajaran pada Tahap Persiapan Bersama (TPB). Program ini dirancang untuk membantu siswa di tingkat sekolah menengah atas dan juga mahasiswa untuk dapat memahami konsep-konsep dasar sains, sekaligus mendukung proses adaptasi dari jenjang pendidikan menengah ke pendidikan tinggi." },
  { key: "INSPIRASI_EDQ", api: "inspirasi_eduquest", label: "INSPIRASI EduQuest",
    fullName: "Kelas Eksplorasi Cendekia",
    desc: "EduQuest ITB 2026: Kelas Eksplorasi Cendekia merupakan salah satu program reguler DITSAMA ITB di bawah naungan Subdirektorat Persiapan Bersama ITB. Program ini diselenggarakan sebagai salah satu upaya Institut Teknologi Bandung dalam mewujudkan visi dan misinya melalui pemberian eksposur dunia perkuliahan kepada siswa Sekolah Menengah Atas (SMA). Melalui program ini, peserta diperkenalkan dengan kehidupan akademik, berbagai bidang keilmuan, serta prospek karier sehingga memiliki bekal dalam menentukan pilihan program studi." },
  { key: "INSPIRASI_SCD", api: "inspirasi_scd",      label: "INSPIRASI SCD",
    fullName: "Petualangan Sang Cendekia",
    desc: "Program Inspirasi - Petualangan Sang Cendekia 2026 merupakan program pengenalan dan pembekalan pra-universitas yang diselenggarakan oleh Direktorat Persiapan Bersama (DITSAMA) Institut Teknologi Bandung (ITB). Program ini dirancang untuk memberikan gambaran menyeluruh mengenai suasana perkuliahan, ragam bidang keilmuan, serta budaya akademik di ITB kepada peserta didik jenjang pendidikan menengah yang berminat melanjutkan studi ke perguruan tinggi." },
  { key: "OSN",           api: "osn",                label: "OSN",
    fullName: "Olimpiade Sains Nasional",
    desc: "Program Pembinaan Pra-OSN SMA Taruna Nusantara Kampus Magelang diselenggarakan sebagai upaya mendukung penguatan kapasitas akademik siswa sekolah menengah atas dalam bidang sains melalui pendampingan terstruktur oleh Tim Pra-Universitas Direktorat Persiapan Bersama Institut Teknologi Bandung. Program ini menjadi bentuk kontribusi nyata perguruan tinggi dalam pembinaan talenta muda Indonesia agar memiliki kesiapan yang lebih baik dalam menghadapi kompetisi sains tingkat nasional, khususnya Olimpiade Sains Nasional. Secara khusus, kegiatan ini bertujuan memberikan pembinaan intensif kepada siswa dalam bidang OSN prioritas, yaitu Matematika, Fisika, Kimia, Biologi, Astronomi, Kebumian, Informatika, Geografi, dan Ekonomi; memperkenalkan pendekatan ilmiah serta atmosfer akademik kampus; membangun jejaring pembinaan antara ITB dan SMA mitra; serta menumbuhkan minat siswa terhadap pengembangan karier di bidang sains dan teknologi." },
  { key: "OPSI",          api: "opsi",               label: "OPSI",
    fullName: "Olimpiade Penelitian Siswa Indonesia",
    desc: "Program Pembinaan OPSI difokuskan pada pendampingan riset yang intensif, dengan tujuan mengembangkan ide yang telah agar dapat disusun menjadi proposal penelitian yang matang, sistematis, dan layak ditindaklanjuti. Pelaksanaan tahap ini dikolaborasikan dengan pendampingan pamong secara luring pada mata pelajaran yang relevan dengan topik riset siswa. Dalam prosesnya, pamong juga mendapatkan materi, arahan, dan pendampingan dari dosen ITB secara daring, sehingga memiliki bekal yang memadai untuk mendampingi siswa secara langsung di sekolah." },
  { key: "RISET",         api: "riset",              label: "Riset",
    fullName: "Riset Kolaboratif",
    desc: "Program Pra-Universitas Riset Kolaboratif merupakan kegiatan pembinaan riset yang dirancang secara bertahap untuk menumbuhkan minat, kemampuan berpikir ilmiah, dan keterampilan menyusun karya ilmiah bagi siswa SMA Taruna Nusantara. Program ini terdiri atas tiga tahapan utama, yaitu Research Exposure (Stage 1) untuk memperkenalkan daya tarik riset dan inovasi, Student Research Ideation (Stage 2) untuk mengembangkan ide riset melalui diskusi bersama pamong dan dosen ITB serta penyusunan proposal, dan Advanced Student Research Project (Stage 3) untuk mendampingi siswa dalam pelaksanaan penelitian, pengumpulan dan analisis data, hingga penyusunan hasil riset dalam bentuk artikel ilmiah. Dalam pelaksanaannya, kegiatan juga dikaitkan dengan pendampingan OPSI 2026 sebagai upaya memperkuat ekosistem riset sekolah, meningkatkan kualitas proposal penelitian siswa, serta membangun budaya ilmiah yang lebih sistematis melalui dukungan pamong, mentor, dan dosen ITB." },
  { key: "BTI",           api: "bti",                label: "BTI",
    fullName: "Bina Talenta Indonesia",
    desc: "Program Bina Talenta Indonesia (BTI) merupakan program pembinaan dan pengembangan talenta peserta didik yang diselenggarakan oleh Pusat Prestasi Nasional (Puspresnas), Kementerian Pendidikan Dasar dan Menengah, melalui pendekatan pembinaan yang terstruktur, sistematis, dan berkelanjutan. Program ini berfokus pada penguatan kompetensi peserta didik di bidang Science, Technology, Engineering, and Mathematics (STEM), Koding, serta Kecerdasan Artifisial (Artificial Intelligence), yang dipadukan dengan pengembangan karakter, keterampilan berpikir kritis, kreativitas, kolaborasi, komunikasi, dan kemampuan pemecahan masalah. Dalam pelaksanaannya, Direktorat Persiapan Bersama (Ditsama) ITB berperan sebagai mitra penyelenggara dengan menyelenggarakan pembinaan bagi murid dan pemandu talenta melalui pembelajaran yang adaptif, kontekstual, berbasis praktik dan proyek, serta didukung oleh narasumber dan sumber daya akademik ITB. Melalui program ini diharapkan terbentuk ekosistem pembinaan talenta yang mampu meningkatkan kapasitas peserta didik dan pemandu talenta sekaligus memperkuat kesiapan generasi muda Indonesia dalam menghadapi perkembangan ilmu pengetahuan, teknologi, dan tantangan global." },
  { key: "WIT",           api: "wit",                label: "WIT",
    fullName: "Wardah Inspiring Teacher",
    desc: "Program kerjasama Direktorat Persiapan Bersama (DITSAMA) dan Wardah pelatihan bidang AI dan STEM untuk guru-guru SD, SMP dan SMA." },
  { key: "MAUNG",         api: "maung",              label: "MAUNG",
    fullName: "Sekolah Manusia Unggul",
    desc: "Sekolah Maung (Sekolah Manusia Unggul) 2026 merupakan program Dinas Pendidikan Provinsi Jawa Barat melalui Bidang Guru dan Tenaga Kependidikan, yang diselenggarakan sebagai langkah awal penyiapan SMA dan SMK Manusia Unggul di Jawa Barat. Program ini merupakan salah satu upaya Pemerintah Provinsi Jawa Barat dalam memastikan kesiapan pendidik untuk mewujudkan generasi yang unggul, berkarakter, dan berdaya saing global. Melalui program ini, 2.946 guru pada 41 SMA/SMK Manusia Unggul diases dan dipetakan kompetensinya, meliputi pedagogi, penguasaan substansi, kepemimpinan, serta karakter berlandaskan filosofi Pancawaluya. Hasil asesmen menjadi dasar penyusunan rencana pengembangan kompetensi bagi setiap guru." },
  // program kegiatan tambahan (dibuat di Pengaturan Akun, kunci "maung_stemba"); dicantumkan di sini agar punya judul, deskripsi, dan PIC.
  // pic = PIC program yang tampil di Kinerja Portofolio walau belum ada kegiatan yang mencatat PIC.
  { key: "MAUNG_STEMBA",  api: "maung_stemba",       label: "MAUNG STEMBA",
    fullName: "Peningkatan Kompetensi Guru Sekolah Maung (Pelatihan Penyusunan Kurikulum STEMBA)",
    pic: "Winda Vellisa Virgiani",
    desc: "Sekolah Maung (Manusia Unggul) adalah program sekolah unggulan jenjang SMA/SMK dari Pemerintah Provinsi Jawa Barat. Programnya mencakup 41 sekolah negeri (28 SMAN dan 13 SMKN) dan bertujuan menghasilkan lulusan yang unggul secara akademik maupun nonakademik serta berkarakter berdasarkan nilai budaya Jawa Barat. Untuk mendukung program ini, program Sekolah Maung bekerja sama dengan Direktorat Persiapan Bersama (DITSAMA) ITB menyelenggarakan Pelatihan Penyusunan Kurikulum STEMBA (Science, Technology, Engineering, Mathematics, Business, Art) pada 30 November-3 Desember 2026 di Kampus ITB Ganesha. Pelatihan ini diikuti 82 guru dan wakil kepala sekolah bagian kurikulum, dua orang dari setiap Sekolah Maung dengan berbagai mata pelajaran yang diampunya. Peserta belajar secara bertahap, mulai dari merancang aktivitas STEMBA untuk mata pelajarannya sendiri, lalu proyek bersama mata pelajaran serumpun, hingga kurikulum lintas mata pelajaran yang berangkat dari persoalan nyata. Hasilnya berupa dokumen Kurikulum STEMBA untuk setiap peserta dan 14 poster kurikulum yang dipresentasikan dan mendapat masukan dari profesor ITB." },
  // kelas luring & daring SUGT dicatat di aplikasi SUGT; kegiatan lainnya dicatat di dashboard ini
  { key: "SUGT",          api: "sugt",               label: "SUGT",
    fullName: "Sekolah Unggul Garuda Transformasi",
    desc: "" },
];

// Total program DITSAMA (termasuk SUGT)
export const TOTAL_PROGRAMS = PROGRAMS.length;

// Mitra / sumber dana bawaan menu Keuangan (sama dengan backend); mitra & program tambahan dari GET /financial/catalog.
// programsByYear = program yang didanai per tahun; "*" = tahun yang tidak punya daftar sendiri. Lebih dari satu = bisa juga "Bersama".
// Nilai api = nama sumber dana di data (TN, YPK, ...), jadi impor dan ekspor tidak berubah.
// Sumber dana dilihat dari mitranya. Pemerintah: BTI (Kemendikdasmen), MAUNG, dan SUGT; Toraja non-pemerintah.
// Mitra lain non-pemerintah (swasta). Mitra baru yang belum ada di daftar ini tampil sebagai "Belum ditentukan".
export const FIN_FUNDING = {
  bti: "gov", maung: "gov", sugt: "gov", toraja: "private",
  inspirasi_eduquest: "private", freeport: "private", ypk: "private", siap_itb: "private", wit: "private", tn: "private",
};

export const FIN_PROGRAMS = [
  { api: "siap_itb",           name: "SIAP ITB", programsByYear: { "*": ["SIAP ITB"] } },
  { api: "inspirasi_eduquest", name: "INSPIRASI EduQuest", programsByYear: { "*": ["INSPIRASI EduQuest"] } },
  { api: "toraja",             name: "Toraja", isMitra: true, programsByYear: { "*": ["INSPIRASI SCD"] } },
  { api: "ypk",                name: "YPK", isMitra: true, programsByYear: { "*": ["INSPIRASI SCD"] } },
  { api: "tn",                 name: "TN (Taruna Nusantara)", isMitra: true, programsByYear: { "*": ["Riset", "OPSI", "OSN"] } },
  { api: "bti",                name: "BTI", programsByYear: { "*": ["BTI"] } },
  { api: "wit",                name: "WIT", programsByYear: { "*": ["WIT"] } },
  { api: "maung",              name: "MAUNG", programsByYear: { "*": ["MAUNG"] } },
  { api: "sugt",               name: "SUGT", programsByYear: { "*": ["SUGT"] } },
  { api: "freeport",           name: "Freeport", isMitra: true, programsByYear: { 2026: ["INSPIRASI EduQuest", "SIAP ITB"], 2025: ["INSPIRASI SCD", "Bridging"] } },
];

// Hak akses (grant) yang bisa diberikan ke peran; satu peran boleh punya beberapa grant (haknya digabung).
// Peran sendiri (Pimpinan, Anggota, PIC OPSI, ...) dibuat Administrator di Pengaturan Akun.
export const GRANTS = [
  ["administrator", "Administrator", "Melihat dan mengubah semua data, termasuk Pengaturan Akun"],
  ["viewer", "Viewer", "Melihat semua data, termasuk Keuangan"],
  ["finance_editor", "Editor Finance", "Melihat semua data, mengubah Keuangan"],
  ["finance_viewer", "Viewer Finance", "Melihat semua data, termasuk Keuangan"],
  ["pic", "PIC", "Melihat semua data kecuali Keuangan, mengubah kegiatan program yang dipilih"],
];

// Fase kegiatan, urut tetap: Persiapan -> Proses -> Fase 1..10 -> Pelaporan
export const PHASES = [
  ["preparation", "Persiapan"], ["process", "Proses"],
  ["phase_1", "Fase 1"], ["phase_2", "Fase 2"], ["phase_3", "Fase 3"], ["phase_4", "Fase 4"], ["phase_5", "Fase 5"],
  ["phase_6", "Fase 6"], ["phase_7", "Fase 7"], ["phase_8", "Fase 8"], ["phase_9", "Fase 9"], ["phase_10", "Fase 10"],
  ["reporting", "Pelaporan"],
];

// Keberjalanan kegiatan
export const PROGRESS = [
  ["as_planned", "Sesuai Rencana"],
  ["there_is_a_problem", "Ada Kendala"],
  ["not_according_to_plan", "Tidak Sesuai Rencana"],
  ["no_rating", "Tidak Ada Penilaian"],
];

export const ISSUE_LEVELS = [["high", "Tinggi"], ["medium", "Sedang"], ["low", "Rendah"]];

// Peran SDM yang umum (boleh ketik peran lain)
// unit asal SDM untuk rekap halaman SDM: fakultas/sekolah ITB, unit kerja ITB lain, atau eksternal
export const SDM_UNITS = ["FMIPA", "SITH", "SF", "FITB", "FTTM", "FTI", "STEI", "FTMD", "FTSL", "SAPPK", "FSRD", "SBM", "Unit kerja ITB lain", "Eksternal"];
export const SDM_POSITIONS = ["Dosen", "Asisten", "Staff", "Mitra"];

// Spreadsheet Keuangan 2026: sinkron dua arah dengan dashboard (Apps Script di spreadsheet: tombol Sinkronkan sekarang, dan otomatis tiap 12 jam)
export const FIN_SHEET_URL = "https://docs.google.com/spreadsheets/d/1lkZ3kXKFDaGS2ox1Rlmixk_AZhZex4e9Knn40GY-i0E/edit";

// Jenis PKS -> persen DPKS (dihitung otomatis di backend)
export const PKS_TYPES = [["Pm", "Pm", 10], ["Pd", "Pd", 20], ["DP", "DP · dana pemerintah", 0]];

// Aplikasi SUGT; cadangan bila ringkasan SUGT dari backend tidak bisa dimuat
export const SUGT_URL = "https://internal.sugtitb.com";
// PIC program SUGT (tampil di Kinerja Portofolio Program; data SUGT tidak membawa nama PIC)
export const SUGT_PIC = "Aziz Satrio";

// Rekap kepesertaan per program (sementara ditulis tetap di sini). `programs` = kode program yang
// tercakup baris itu; Riset, OPSI, dan OSN direkap bersama. Status: "Terlayani" atau "Proses PKS".
// period = periode kegiatan rekap ini; filter Periode lain di dashboard menyembunyikannya
export const REKAP_PESERTA = [
  { label: "Riset + OPSI + OSN", programs: ["riset", "opsi", "osn"], value: 1295, status: "Terlayani", period: "2026" },
  { label: "SIAP",               programs: ["siap_itb"],             value: 697,  status: "Terlayani", period: "2026" },
  { label: "BTI",                programs: ["bti"],                  value: 60,   status: "Terlayani", period: "2026" },
  { label: "EduQuest",           programs: ["inspirasi_eduquest"],   value: 42,   status: "Terlayani", period: "2026" },
  { label: "Inspirasi",          programs: ["inspirasi_scd"],        value: 8,    status: "Terlayani", period: "2026" },
  { label: "SUGT",               programs: ["sugt"],                 value: 5880, status: "Proses PKS", period: "2026" },
  { label: "WIT",                programs: ["wit"],                  value: 500,  status: "Proses PKS", period: "2026" },
  { label: "MAUNG",              programs: ["maung"],                value: 3000, status: "Proses PKS", period: "2026" },
  { label: "MAUNG STEMBA",       programs: ["maung_stemba"],         value: 82,   status: "Terlayani", period: "2026" },
];

// Dua dashboard DITSAMA (pilihan setelah masuk di "/" dan tombol "Pindah ke …" di menu). Satu login untuk keduanya.
export const DASHBOARDS = [
  { key: "pra", to: "/dashboard", label: "Pra-Universitas", icon: "grad",
    title: "Dashboard Pra-Universitas DITSAMA 2026",
    desc: "Pemantauan program, kegiatan, peserta, pengajar, dan keuangan Pra-Universitas." },
  { key: "persiapan", to: "/pendidikan-persiapan", label: "Pendidikan Persiapan", icon: "book",
    title: "Dashboard Pendidikan Persiapan DITSAMA 2026",
    desc: "Data akademik TPB dan pembinaan karakter mahasiswa." },
];

// Struktur Organisasi Ditsama (dari "2026_Summary Ditsama", slide Struktur Organisasi), tampil di tab Struktur Organisasi halaman masuk.
// Urutan seperti di slide: Pendidikan Persiapan (kiri), Pra-Universitas (kanan). Nama kosong = belum tercantum di sumber.
export const ORG = {
  director: { role: "Direktur Persiapan Bersama", name: "Prof. Dr. Fatimah Arofiati Noor" },
  secretariat: { role: "Kepala Sekretariat", name: "" },
  subdirectorates: [
    { key: "persiapan", role: "Kepala Subdirektorat Pendidikan Persiapan", name: "Dr. Anton Timur Jaelani",
      sections: [
        { role: "Kepala Seksi Pendidikan Sains Dasar", name: "Fandy Gustiara, M.Pmat." },
        { role: "Kepala Seksi Pendidikan Mata Kuliah Wajib ITB dan Mata Kuliah Umum", name: "Asep Setiawan, S.Kom" },
        { role: "Kepala Seksi Pembinaan Keterampilan Interpersonal", name: "Rahmat Slamet Suhendi, S.T." },
      ] },
    { key: "pra", role: "Kepala Subdirektorat Pra-Universitas", name: "Oktofa Yudha Sudrajad, PhD.",
      sections: [
        { role: "Kepala Seksi Administrasi Pra-Universitas", name: "Dr. Novya Ekawati" },
        { role: "Kepala Seksi Operasional Pra-Universitas", name: "Peri, S.Kom" },
      ] },
  ],
};

// situs yang boleh menampilkan dashboard di dalam iframe dengan masuk otomatis (aplikasi eksekutif ITB)
export const EMBED_PARENTS = (import.meta.env.VITE_EMBED_PARENTS || "https://perspekta.itb.ac.id").split(",");
