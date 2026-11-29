// Tiny helpers for reading the request body and writing JSON responses,
// so the handlers work the same under Vercel and the local dev server.

export function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export function sendError(res, status, message) {
  sendJson(res, status, { error: message })
}

export async function readBody(req) {
  // Vercel may have already parsed JSON into req.body.
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string' && req.body.length) {
    try { return JSON.parse(req.body) } catch { return {} }
  }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return {} }
}
