export const DEFAULT_THEME = 'tinta';

/**
 * Colour theme presets (styles/themes/palettes.css). The admin picks one in
 * Pengaturan > Tampilan; keys match THEMES in src/models/app_settings.rs.
 */
export const THEMES = [
    { value: 'tinta', name: 'Tinta', description: 'Kertas HVS dan tinta stempel ungu.' },
    { value: 'samudra', name: 'Samudra', description: 'Biru laut dalam, sejuk dan tenang.' },
    { value: 'hutan', name: 'Hutan', description: 'Hijau daun di atas kertas sage.' },
    { value: 'marun', name: 'Marun', description: 'Merah anggur yang tegas dan resmi.' },
    { value: 'grafit', name: 'Grafit', description: 'Monokrom; warna hanya untuk status.' },
    { value: 'kunyit', name: 'Kunyit', description: 'Amber rempah di atas abu hangat.' },
    { value: 'nila', name: 'Nila', description: 'Indigo bersih di atas abu muda.' },
    { value: 'toska', name: 'Toska', description: 'Hijau toska yang segar.' },
    { value: 'lentera', name: 'Lentera', description: 'Emas lentera di atas cokelat malam.' },
    { value: 'anggrek', name: 'Anggrek', description: 'Fuchsia anggrek yang berani.' },
    { value: 'saga', name: 'Saga', description: 'Merah saga yang menyala.' },
    { value: 'bara', name: 'Bara', description: 'Jingga bara di atas batu hangat.' },
    { value: 'langit', name: 'Langit', description: 'Biru langit cerah.' },
    { value: 'pasir', name: 'Pasir', description: 'Cokelat pasir pantai yang lembut.' },
    { value: 'daun-malam', name: 'Daun Malam', description: 'Hijau terang di atas hitam pekat.' },
    { value: 'kode', name: 'Kode', description: 'Biru di atas grafit malam, ala editor kode.' },
    { value: 'kobalt', name: 'Kobalt', description: 'Biru kobalt yang tegas.' },
    { value: 'senyap', name: 'Senyap', description: 'Periwinkle redup di atas hitam.' },
    { value: 'korporat', name: 'Korporat', description: 'Biru dongker formal.' },
    { value: 'emas', name: 'Emas', description: 'Emas tua di atas gading.' },
    { value: 'kecubung', name: 'Kecubung', description: 'Ungu kecubung di atas malam.' },
    { value: 'klinik', name: 'Klinik', description: 'Biru medis yang menenangkan.' },
    { value: 'violet', name: 'Violet', description: 'Violet modern yang ramah.' },
    { value: 'arang', name: 'Arang', description: 'Arang hitam di atas krem pucat.' },
    { value: 'pucuk', name: 'Pucuk', description: 'Hijau pucuk daun yang cerah.' },
    { value: 'pinus', name: 'Pinus', description: 'Hijau pinus yang teduh.' },
    { value: 'neon', name: 'Neon', description: 'Magenta neon di atas biru tengah malam.' },
    { value: 'lavender', name: 'Lavender', description: 'Lavender lembut di atas hitam.' },
    { value: 'sinyal', name: 'Sinyal', description: 'Kuning sinyal di atas hitam.' },
    { value: 'bata', name: 'Bata', description: 'Merah bata yang kokoh.' },
    { value: 'limau', name: 'Limau', description: 'Hijau limau yang segar.' },
    { value: 'jambu', name: 'Jambu', description: 'Merah muda jambu di atas hitam.' },
    { value: 'batu', name: 'Batu', description: 'Abu batu alam yang netral.' },
];

export const DEFAULT_STYLE = 'standar';

/**
 * Style presets (styles/themes/styles.css): shape, lines, shadows and type, combined
 * with any colour theme. Keys match STYLES in src/models/app_settings.rs.
 */
export const STYLES = [
    { value: 'standar', name: 'Standar', description: 'Sudut sedang, garis tipis, tanpa bayangan diam.' },
    { value: 'brutal', name: 'Brutal', description: 'Persegi, garis tebal bertinta, bayangan keras, tombol huruf kapital.' },
    { value: 'lembut', name: 'Lembut', description: 'Sudut bulat besar, garis samar, lembaran melayang.' },
    { value: 'terminal', name: 'Terminal', description: 'Huruf monospace, persegi dan datar seperti konsol.' },
    { value: 'editorial', name: 'Editorial', description: 'Huruf serif ala majalah, sudut nyaris tajam.' },
    { value: 'ringkas', name: 'Ringkas', description: 'Jarak dirapatkan agar lebih banyak baris muat.' },
];
