import ExcelJS from 'exceljs';

const COLUMNS = [
  { header: 'id', key: 'id', width: 14 },
  { header: 'category', key: 'category', width: 16 },
  { header: 'title', key: 'title', width: 22 },
  { header: 'question', key: 'question', width: 52 },
  { header: 'audioText', key: 'audioText', width: 52 },
  { header: 'explanation', key: 'explanation', width: 38 },
  { header: 'level', key: 'level', width: 8 },
  { header: 'type', key: 'type', width: 16 },
  { header: 'options', key: 'options', width: 36 },
  { header: 'correctAnswer', key: 'correctAnswer', width: 18 },
  { header: 'illustrationKind', key: 'illustrationKind', width: 17 },
  { header: 'illustrationTotal', key: 'illustrationTotal', width: 16 },
  { header: 'illustrationPresent', key: 'illustrationPresent', width: 18 },
  { header: 'isPublished', key: 'isPublished', width: 13 },
  { header: 'isFree', key: 'isFree', width: 10 },
  { header: 'sortOrder', key: 'sortOrder', width: 11 },
  { header: 'audioUrl', key: 'audioUrl', width: 32 },
  { header: 'imageUrl', key: 'imageUrl', width: 32 },
];

const REQUIRED_HEADERS = [
  'id', 'category', 'title', 'question', 'audioText', 'explanation', 'level', 'type',
  'options', 'correctAnswer', 'illustrationKind', 'illustrationTotal', 'illustrationPresent', 'isPublished',
];

const ILLUSTRATION_KINDS = [
  'apel', 'semangka', 'jeruk', 'bola', 'buku', 'ikan', 'permen', 'hati', 'tangan', 'rumah',
  'air', 'mobil', 'bunga', 'kucing', 'payung', 'lampu', 'baju', 'kue', 'puzzle', 'api',
];

function cellValue(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text ?? '').join('');
    if ('result' in value) return cellValue(value.result);
    if ('text' in value) return String(value.text);
    if ('hyperlink' in value) return String(value.hyperlink);
  }
  return value;
}

function parseBoolean(value, field) {
  if (value === '' || value == null) return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 1) return true;
  if (value === 0) return false;
  const normalized = String(value).trim().toLowerCase();
  if (['true', 'ya', '1'].includes(normalized)) return true;
  if (['false', 'tidak', '0'].includes(normalized)) return false;
  throw new Error(`${field} harus TRUE atau FALSE.`);
}

function parseOptionalNumber(value) {
  if (value === '' || value == null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : value;
}

export async function buildCardsWorkbook(cards) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'DengarYuk';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Kartu');
  sheet.columns = COLUMNS;
  sheet.freezeViews = [{ ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: COLUMNS.length },
  };

  const headerRow = sheet.getRow(1);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF2B2B2B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC93C' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE8DFC5' } },
      left: { style: 'thin', color: { argb: 'FFE8DFC5' } },
      bottom: { style: 'thin', color: { argb: 'FFE8DFC5' } },
      right: { style: 'thin', color: { argb: 'FFE8DFC5' } },
    };
  });

  sheet.addRows(
    cards.map((card) => ({
      id: card.id,
      category: card.category,
      title: card.title,
      question: card.question,
      audioText: card.audioText,
      explanation: card.explanation,
      level: card.level,
      type: card.type,
      options: card.options?.join('|') ?? '',
      correctAnswer: card.correctAnswer,
      illustrationKind: card.illustration.kind,
      illustrationTotal: card.illustration.total,
      illustrationPresent: card.illustration.present,
      isPublished: card.isPublished !== false,
      isFree: Boolean(card.isFree),
      sortOrder: card.sortOrder ?? '',
      audioUrl: card.audioUrl ?? '',
      imageUrl: card.imageUrl ?? '',
    })),
  );

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.alignment = { vertical: 'top', wrapText: true };
    row.height = 30;
  });

  const categories = 'matematika,memory,logika,nilai,kemandirian,keamanan';
  const typeList = 'PILIH_GAMBAR,YA_TIDAK,LISAN';
  sheet.dataValidations.add('B2:B10000', { type: 'list', formulae: [`"${categories}"`], allowBlank: true, showErrorMessage: true, errorTitle: 'Materi tidak valid', error: 'Pilih materi dari daftar.' });
  sheet.dataValidations.add('G2:G10000', { type: 'list', formulae: ['"1,2"'], allowBlank: true, showErrorMessage: true, errorTitle: 'Level tidak valid', error: 'Level harus 1 atau 2.' });
  sheet.dataValidations.add('H2:H10000', { type: 'list', formulae: [`"${typeList}"`], allowBlank: true, showErrorMessage: true, errorTitle: 'Tipe tidak valid', error: 'Pilih tipe jawaban dari daftar.' });
  sheet.dataValidations.add(`K2:K10000`, { type: 'list', formulae: [`"${ILLUSTRATION_KINDS.join(',')}"`], allowBlank: true, showErrorMessage: true, errorTitle: 'Ilustrasi tidak valid', error: 'Pilih jenis ilustrasi dari daftar.' });
  sheet.dataValidations.add('N2:O10000', { type: 'list', formulae: ['"TRUE,FALSE"'], allowBlank: true, showErrorMessage: true, errorTitle: 'Nilai boolean tidak valid', error: 'Gunakan TRUE atau FALSE.' });

  const guide = workbook.addWorksheet('Petunjuk');
  guide.columns = [{ header: 'Petunjuk Import Kartu DengarYuk', key: 'petunjuk', width: 120 }];
  const guideLines = [
    'Satu baris pada sheet Kartu adalah satu kartu soal.',
    'Kolom options dipisah dengan tanda | (contoh: apel:1|apel:2|apel:3). Untuk LISAN, kosongkan kolom options.',
    'correctAnswer harus sama persis dengan salah satu nilai di kolom options (kecuali LISAN berisi contoh jawaban).',
    'illustrationTotal maksimal 12 dan illustrationPresent tidak boleh lebih besar dari illustrationTotal.',
    'Kosongkan audioUrl agar MP3 dibuat otomatis oleh server saat import/simpan kartu.',
    'Import tidak menghapus kartu yang tidak ada di file; mode di aplikasi Admin menentukan kartu baru saja atau perbarui berdasarkan ID.',
  ];
  guide.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF2B2B2B' } };
  guideLines.forEach((line, index) => {
    const cell = guide.getCell(`A${index + 2}`);
    cell.value = `• ${line}`;
    cell.alignment = { wrapText: true, vertical: 'top' };
    guide.getRow(index + 2).height = 30;
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function parseCardsWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheet = workbook.getWorksheet('Kartu') || workbook.worksheets[0];
  if (!sheet) throw new Error('Sheet Kartu tidak ditemukan.');

  const headerRow = sheet.getRow(1);
  const headerIndex = new Map();
  for (let column = 1; column <= COLUMNS.length; column++) {
    const header = String(cellValue(headerRow.getCell(column).value) ?? '').trim();
    if (header) headerIndex.set(header, column);
  }

  const missing = REQUIRED_HEADERS.filter((header) => !headerIndex.has(header));
  if (missing.length > 0) {
    throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(', ')}`);
  }

  const rawValue = (row, header) => {
    const column = headerIndex.get(header);
    return column ? cellValue(row.getCell(column).value) : '';
  };

  const rows = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const hasValue = COLUMNS.some(({ header }) => String(rawValue(row, header) ?? '').trim() !== '');
    if (!hasValue) continue;

    const optionsText = String(rawValue(row, 'options') ?? '').trim();
    const payload = {
      id: String(rawValue(row, 'id') ?? '').trim(),
      category: String(rawValue(row, 'category') ?? '').trim(),
      title: String(rawValue(row, 'title') ?? '').trim(),
      question: String(rawValue(row, 'question') ?? '').trim(),
      audioText: String(rawValue(row, 'audioText') ?? '').trim(),
      explanation: String(rawValue(row, 'explanation') ?? '').trim(),
      level: parseOptionalNumber(rawValue(row, 'level')),
      type: String(rawValue(row, 'type') ?? '').trim(),
      options: optionsText ? optionsText.split('|').map((option) => option.trim()).filter(Boolean) : undefined,
      correctAnswer: String(rawValue(row, 'correctAnswer') ?? '').trim(),
      illustration: {
        kind: String(rawValue(row, 'illustrationKind') ?? '').trim(),
        total: parseOptionalNumber(rawValue(row, 'illustrationTotal')),
        present: parseOptionalNumber(rawValue(row, 'illustrationPresent')),
      },
      isPublished: parseBoolean(rawValue(row, 'isPublished'), 'isPublished'),
      isFree: parseBoolean(rawValue(row, 'isFree'), 'isFree'),
      sortOrder: parseOptionalNumber(rawValue(row, 'sortOrder')),
      audioUrl: String(rawValue(row, 'audioUrl') ?? '').trim() || undefined,
      imageUrl: String(rawValue(row, 'imageUrl') ?? '').trim() || undefined,
    };
    rows.push({ rowNumber, payload });
  }

  return rows;
}
