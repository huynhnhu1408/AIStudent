const fs = require('fs/promises');
const path = require('path');
const { randomBytes } = require('crypto');

const coverDirectory = path.join(__dirname, '..', '..', 'uploads', 'subjects');
const formats = [
  {
    mimeType: 'image/jpeg',
    extension: 'jpg',
    matches: buffer => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  },
  {
    mimeType: 'image/png',
    extension: 'png',
    matches: buffer => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  {
    mimeType: 'image/gif',
    extension: 'gif',
    matches: buffer => buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)),
  },
  {
    mimeType: 'image/webp',
    extension: 'webp',
    matches: buffer => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
  },
];

const getSubjectCoverExtension = file => {
  const format = formats.find(({ mimeType, matches }) => mimeType === file.mimetype && matches(file.buffer));
  return format?.extension || null;
};

const saveSubjectCover = async file => {
  const extension = getSubjectCoverExtension(file);
  if (!extension) {
    const error = new Error('Ảnh bìa không hợp lệ hoặc định dạng không được hỗ trợ');
    error.status = 400;
    throw error;
  }

  await fs.mkdir(coverDirectory, { recursive: true });
  const filename = `${randomBytes(16).toString('hex')}.${extension}`;
  await fs.writeFile(path.join(coverDirectory, filename), file.buffer, { flag: 'wx' });
  return `/uploads/subjects/${filename}`;
};

const removeSubjectCover = async coverUrl => {
  const match = /^\/uploads\/subjects\/([a-f0-9]{32}\.(?:jpg|png|gif|webp))$/.exec(coverUrl || '');
  if (!match) return;

  try {
    await fs.unlink(path.join(coverDirectory, match[1]));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
};

module.exports = { getSubjectCoverExtension, saveSubjectCover, removeSubjectCover };
