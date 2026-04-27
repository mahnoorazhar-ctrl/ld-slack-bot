const { google } = require('googleapis');
const mammoth = require('mammoth');
const pdfParse = require('pdf-parse');
const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

function getDriveClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });
  return google.drive({ version: 'v3', auth });
}

async function listDriveFiles(drive) {
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!folderId) {
    console.warn('⚠️  GOOGLE_DRIVE_FOLDER_ID not set — skipping Drive');
    return [];
  }

  const res = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false and (
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' or
      mimeType = 'application/vnd.google-apps.document' or
      mimeType = 'application/pdf' or
      mimeType = 'text/plain' or
      mimeType = 'text/markdown' or
      mimeType = 'text/csv' or
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or
      mimeType = 'application/vnd.ms-excel' or
      mimeType = 'application/vnd.google-apps.spreadsheet' or
      mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation' or
      mimeType = 'application/vnd.ms-powerpoint' or
      mimeType = 'application/vnd.google-apps.presentation'
    )`,
    fields: 'files(id, name, mimeType)',
  });

  return res.data.files || [];
}

async function extractTextFromDriveFile(drive, file) {
  try {
    let content = '';

    if (file.mimeType === 'application/vnd.google-apps.document') {
      // Google Doc → plain text
      const res = await drive.files.export(
        { fileId: file.id, mimeType: 'text/plain' },
        { responseType: 'text' }
      );
      content = res.data;

    } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
      // Google Sheets → CSV
      const res = await drive.files.export(
        { fileId: file.id, mimeType: 'text/csv' },
        { responseType: 'text' }
      );
      content = res.data;

    } else if (file.mimeType === 'application/vnd.google-apps.presentation') {
      // Google Slides → plain text
      const res = await drive.files.export(
        { fileId: file.id, mimeType: 'text/plain' },
        { responseType: 'text' }
      );
      content = res.data;

    } else if (file.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      // Word .docx
      const res = await drive.files.get(
        { fileId: file.id, alt: 'media' },
        { responseType: 'arraybuffer' }
      );
      const buffer = Buffer.from(res.data);
      const result = await mammoth.extractRawText({ buffer });
      content = result.value;

    } else if (file.mimeType === 'application/pdf') {
      // PDF
      const res = await drive.files.get(
        { fileId: file.id, alt: 'media' },
        { responseType: 'arraybuffer' }
      );
      const buffer = Buffer.from(res.data);
      const result = await pdfParse(buffer);
      content = result.text;

    } else if (
      file.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimeType === 'application/vnd.ms-excel'
    ) {
      // Excel .xlsx / .xls
      const res = await drive.files.get(
        { fileId: file.id, alt: 'media' },
        { responseType: 'arraybuffer' }
      );
      const buffer = Buffer.from(res.data);
      const workbook = xlsx.read(buffer, { type: 'buffer' });
      const texts = workbook.SheetNames.map((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        return `[Sheet: ${sheetName}]\n${xlsx.utils.sheet_to_csv(sheet)}`;
      });
      content = texts.join('\n\n');

    } else if (
      file.mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
      file.mimeType === 'application/vnd.ms-powerpoint'
    ) {
      // PowerPoint - export as plain text via Google's conversion
      try {
        const res = await drive.files.export(
          { fileId: file.id, mimeType: 'text/plain' },
          { responseType: 'text' }
        );
        content = res.data;
      } catch {
        content = '[PowerPoint file — text extraction not supported for this format]';
      }

    } else {
      // Plain text / CSV / Markdown
      const res = await drive.files.get(
        { fileId: file.id, alt: 'media' },
        { responseType: 'text' }
      );
      content = res.data;
    }

    return `\n\n--- Document: ${file.name} ---\n${content.trim()}`;
  } catch (err) {
    console.error(`Failed to extract ${file.name}:`, err.message);
    return '';
  }
}

async function loadLocalDocs() {
  const docsDir = path.join(__dirname, '../docs-library');
  if (!fs.existsSync(docsDir)) return '';

  const files = fs.readdirSync(docsDir).filter((f) =>
    ['.txt', '.md', '.docx', '.pdf', '.xlsx', '.xls', '.csv', '.pptx'].includes(
      path.extname(f).toLowerCase()
    )
  );

  let combined = '';
  for (const file of files) {
    const filePath = path.join(docsDir, file);
    const ext = path.extname(file).toLowerCase();
    try {
      if (ext === '.docx') {
        const result = await mammoth.extractRawText({ path: filePath });
        combined += `\n\n--- Document: ${file} ---\n${result.value.trim()}`;
      } else if (ext === '.pdf') {
        const buffer = fs.readFileSync(filePath);
        const result = await pdfParse(buffer);
        combined += `\n\n--- Document: ${file} ---\n${result.text.trim()}`;
      } else if (ext === '.xlsx' || ext === '.xls') {
        const workbook = xlsx.readFile(filePath);
        const texts = workbook.SheetNames.map((sheetName) => {
          const sheet = workbook.Sheets[sheetName];
          return `[Sheet: ${sheetName}]\n${xlsx.utils.sheet_to_csv(sheet)}`;
        });
        combined += `\n\n--- Document: ${file} ---\n${texts.join('\n\n')}`;
      } else {
        const text = fs.readFileSync(filePath, 'utf-8');
        combined += `\n\n--- Document: ${file} ---\n${text.trim()}`;
      }
    } catch (err) {
      console.error(`Failed to read local file ${file}:`, err.message);
    }
  }
  return combined;
}

async function loadAllDocuments() {
  let allContent = '';

  try {
    const drive = getDriveClient();
    const files = await listDriveFiles(drive);
    console.log(`📂 Found ${files.length} files in Google Drive folder`);

    for (const file of files) {
      console.log(`  📄 Loading: ${file.name}`);
      const text = await extractTextFromDriveFile(drive, file);
      allContent += text;
    }
  } catch (err) {
    console.error('Google Drive error:', err.message);
    console.log('⚠️  Falling back to local docs only');
  }

  const localContent = await loadLocalDocs();
  allContent += localContent;

  if (!allContent.trim()) {
    return 'No L&D documents found. Please add documents to the Google Drive folder or local docs-library folder.';
  }

  return allContent;
}

module.exports = { loadAllDocuments };
