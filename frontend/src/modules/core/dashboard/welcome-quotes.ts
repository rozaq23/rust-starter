export type WelcomeQuote = {
  id: string;
  category: string;
  text: string;
  source: string;
  image: string;
};

// The twelve quotes the old welcome slideshow rotated; each id names its banner photo.
const QUOTES: readonly Omit<WelcomeQuote, "image">[] = [
  {
    id: "smart-work",
    category: "Kerja Cerdas & Efisiensi",
    text: "Bekerja cerdas bukan berarti mengurangi komitmen, melainkan melipatgandakan dampak dengan strategi terarah dan alat yang tepat.",
    source: "Prinsip Produktivitas Modern",
  },
  {
    id: "strategy",
    category: "Strategi & Fokus",
    text: "Berikan saya enam jam untuk menebang sebatang pohon, dan saya akan menghabiskan empat jam pertama untuk mengasah kapak.",
    source: "Abraham Lincoln",
  },
  {
    id: "automation",
    category: "Inovasi & Digitalisasi",
    text: "Teknologi dan otomatisasi hadir untuk membebaskan waktu terbaik kita agar fokus pada ide, inovasi, dan keputusan berdampak besar.",
    source: "Filosofi Sistem Modern",
  },
  {
    id: "sunrise",
    category: "Etos Kerja & Profesionalisme",
    text: "Sesungguhnya Allah mencintai seseorang yang apabila bekerja, ia mengerjakannya dengan itqan (profesional, tekun, dan sebaik-baiknya).",
    source: "HR. Ath-Thabrani",
  },
  {
    id: "teamwork",
    category: "Sinergi & Kolaborasi",
    text: "Kerja tim yang cerdas bukanlah sekadar sekelompok orang yang bekerja sendiri-sendiri, melainkan orkestrasi keahlian yang menciptakan lompatan luar biasa.",
    source: "Manajemen Kolaboratif",
  },
  {
    id: "craftsmanship",
    category: "Kemandirian & Integritas",
    text: "Tidaklah seseorang memakan makanan yang lebih baik daripada makanan dari hasil kerja cerdas dan kemandirian tangannya sendiri.",
    source: "HR. Al-Bukhari",
  },
  {
    id: "mountain",
    category: "Ketangguhan & Target",
    text: "Puncak keberhasilan tidak diraih secara kebetulan, melainkan oleh mereka yang memadukan tekad baja dengan perencanaan yang matang.",
    source: "Mentalitas Pemenang",
  },
  {
    id: "growth",
    category: "Kaizen & Konsistensi",
    text: "Amalan dan ikhtiar yang paling dicintai adalah yang dikerjakan secara konsisten dan terus bertumbuh, walaupun dimulai dari langkah kecil.",
    source: "HR. Al-Bukhari & Muslim",
  },
  {
    id: "vision",
    category: "Visi & Eksekusi",
    text: "Visi tanpa eksekusi adalah ilusi. Namun eksekusi tanpa visi adalah pemborosan energi. Selaraskan keduanya untuk lompatan bisnis berkelanjutan.",
    source: "Kepemimpinan Strategis",
  },
  {
    id: "path",
    category: "Langkah Awal & Arah",
    text: "Perjalanan seribu mil dimulai dengan satu langkah nyata. Pastikan setiap langkah terukur dan mengarah ke tujuan yang tepat.",
    source: "Lao Tzu",
  },
  {
    id: "resilience",
    category: "Disiplin & Ketekunan",
    text: "Kerja keras dan kerja cerdas berjalan beriringan: kerja cerdas menentukan arah efisiensi, ketekunan memastikan sampai ke garis akhir.",
    source: "Etos Kerja Unggul",
  },
  {
    id: "balance",
    category: "Ketenangan & Kejernihan",
    text: "Pikiran yang jernih dan tenang melahirkan keputusan bisnis paling tajam. Seimbangkan ritme kerja dengan rasa syukur dan integritas.",
    source: "Keseimbangan Profesional",
  },
];

export const WELCOME_QUOTES: readonly WelcomeQuote[] = QUOTES.map(({ id, category, text, source }) => ({
  id,
  category,
  text,
  source,
  image: `/banners/${id}.webp`,
}));

/** One quote per visit. */
export function pickQuote(random: () => number = Math.random): WelcomeQuote {
  return WELCOME_QUOTES[Math.min(WELCOME_QUOTES.length - 1, Math.floor(random() * WELCOME_QUOTES.length))];
}
