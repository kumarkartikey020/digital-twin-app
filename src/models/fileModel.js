const db = require('../db');

async function create(file) {
  if (file.id) {
    const result = await db.query(
      'INSERT INTO files (id, user_id, storage_provider, bucket, object_key, url, content_type, size_bytes, file_data, is_public) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, user_id, storage_provider, bucket, object_key, url, content_type, size_bytes, is_public, created_at',
      [
        file.id,
        file.userId,
        file.storageProvider,
        file.bucket,
        file.objectKey,
        file.url,
        file.contentType || null,
        file.sizeBytes || null,
        file.fileData || null,
        Boolean(file.isPublic)
      ]
    );
    return result.rows[0];
  }

  const result = await db.query(
    'INSERT INTO files (user_id, storage_provider, bucket, object_key, url, content_type, size_bytes, file_data, is_public) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, user_id, storage_provider, bucket, object_key, url, content_type, size_bytes, is_public, created_at',
    [
      file.userId,
      file.storageProvider,
      file.bucket,
      file.objectKey,
      file.url,
      file.contentType || null,
      file.sizeBytes || null,
      file.fileData || null,
      Boolean(file.isPublic)
    ]
  );
  return result.rows[0];
}

async function findById(id) {
  const result = await db.query(
    'SELECT id, user_id, storage_provider, bucket, object_key, url, content_type, size_bytes, is_public, created_at FROM files WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

async function findPublicById(id) {
  const result = await db.query(
    'SELECT id, content_type, size_bytes, is_public, file_data FROM files WHERE id = $1 AND is_public = true',
    [id]
  );
  return result.rows[0] || null;
}

module.exports = {
  create,
  findById,
  findPublicById
};
