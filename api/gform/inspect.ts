export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawUrl =
    (req.method === 'POST' ? req.body?.url : req.query?.url) || '';
  const targetUrl = String(rawUrl).trim();

  if (
    !targetUrl ||
    !targetUrl.startsWith('http') ||
    (!targetUrl.includes('docs.google.com/forms') &&
      !targetUrl.includes('forms.gle/'))
  ) {
    return res.status(400).json({
      success: false,
      message: 'URL Google Form tidak valid.',
    });
  }

  try {
    const viewUrl = targetUrl.includes('docs.google.com/forms')
      ? targetUrl.replace(
          /\/(viewform|edit|formResponse)(\?.*)?(#.*)?$/i,
          '/viewform'
        )
      : targetUrl;

    const response = await fetch(viewUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: `Gagal membaca Google Form (HTTP ${response.status}).`,
      });
    }

    const html = await response.text();
    const match = html.match(
      /FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/
    );
    if (!match || !match[1]) {
      return res.status(422).json({
        success: false,
        message: 'Struktur pertanyaan Google Form tidak dapat dibaca.',
      });
    }

    const data = JSON.parse(match[1]);
    const items = data?.[1]?.[1];
    if (!Array.isArray(items)) {
      return res.status(422).json({
        success: false,
        message: 'Daftar field Google Form tidak ditemukan.',
      });
    }

    const idMatch =
      response.url.match(/\/forms\/d\/e\/([a-zA-Z0-9_-]+)/i) ||
      response.url.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/i) ||
      viewUrl.match(/\/forms\/d\/e\/([a-zA-Z0-9_-]+)/i);

    const schema: any = {
      formId: idMatch?.[1] || undefined,
      formUrl: viewUrl,
      title:
        typeof data?.[1]?.[8] === 'string' ? data[1][8].trim() : undefined,
      fields: {},
      options: {},
      questions: {},
    };

    for (const item of items) {
      if (!Array.isArray(item)) continue;
      const title = String(item[1] || '').trim();
      const upper = title.toUpperCase();
      const entries = item[4];
      if (!Array.isArray(entries) || entries.length === 0 || !entries[0]?.[0])
        continue;

      const entryId = `entry.${entries[0][0]}`;
      const rawOpts = Array.isArray(entries[0][1]) ? entries[0][1] : [];
      const opts = rawOpts
        .map((o: any) => (Array.isArray(o) ? String(o[0] || '').trim() : ''))
        .filter(Boolean);

      const qMatch =
        upper.match(/^(?:SOAL\s*(?:NO\.?|NOMOR)?\s*|NO\.?\s*)(\d+)\b/) ||
        upper.match(/^(\d+)\s*[.):-]/);
      if (qMatch) {
        const qNum = parseInt(qMatch[1], 10);
        if (!isNaN(qNum) && qNum > 0) {
          schema.questions[qNum] = entryId;
        }
      } else if (
        upper.includes('NAMA LENGKAP') ||
        upper === 'NAMA' ||
        upper.includes('NAMA PESERTA')
      ) {
        schema.fields.namaLengkap = entryId;
      } else if (
        upper.includes('NIK') ||
        upper.includes('NIP') ||
        upper.includes('ID PESERTA')
      ) {
        schema.fields.nik = entryId;
      } else if (upper.includes('CABANG')) {
        schema.fields.cabang = entryId;
        if (opts.length) schema.options.cabang = opts;
      } else if (upper.includes('NAMA TOKO')) {
        schema.fields.namaToko = entryId;
      } else if (upper.includes('KODE TOKO')) {
        schema.fields.kodeToko = entryId;
      } else if (upper.includes('JABATAN')) {
        schema.fields.jabatan = entryId;
        if (opts.length) schema.options.jabatan = opts;
      } else if (upper.includes('TANGGAL')) {
        schema.fields.tanggalTest = entryId;
      } else if (upper.includes('JENIS') || upper.includes('TIPE')) {
        schema.fields.jenisTest = entryId;
        if (opts.length) schema.options.jenisTest = opts;
      }
    }

    return res.status(200).json({
      success: true,
      schema,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: err?.message || 'Gagal menginspeksi Google Form.',
    });
  }
}
