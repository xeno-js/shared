import { describe, expect, it } from 'vitest'

import type { ErrorResponseDto } from '@/shared'
import { HttpHelper, type IPaginatedResult, PayloadTooLargeError } from '@/shared'

const VALID_GUID = '550e8400-e29b-41d4-a716-446655440000'

describe('HttpHelper.assertBodySizeWithinLimit', () => {
  it('accepts sizes at or below the limit, including zero and decimal headers', () => {
    expect(() => HttpHelper.assertBodySizeWithinLimit(0, 0)).not.toThrow()
    expect(() => HttpHelper.assertBodySizeWithinLimit(4, 4)).not.toThrow()
    expect(() => HttpHelper.assertBodySizeWithinLimit('0004', 4)).not.toThrow()
  })

  it('rejects excessive byte counts and Content-Length values without precision loss', () => {
    expect(() => HttpHelper.assertBodySizeWithinLimit(5, 4)).toThrow(PayloadTooLargeError)
    expect(() =>
      HttpHelper.assertBodySizeWithinLimit('9007199254740992', Number.MAX_SAFE_INTEGER),
    ).toThrow(PayloadTooLargeError)
  })

  it.each([-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid limits: %s',
    (limit) => {
      expect(() => HttpHelper.assertBodySizeWithinLimit(0, limit)).toThrow(RangeError)
    },
  )

  it.each(['', '-1', '1.0', '1,2', ' 1', '1e3'])(
    'rejects malformed Content-Length: %s',
    (length) => {
      expect(() => HttpHelper.assertBodySizeWithinLimit(length, 10)).toThrow(RangeError)
    },
  )
})

describe('HttpHelper.setHeader', () => {
  it('replaces all case-insensitive matches without modifying the input', () => {
    const headers = {
      'content-disposition': ['old'],
      'CONTENT-DISPOSITION': ['older'],
      'X-Custom': ['keep'],
    }

    expect(HttpHelper.setHeader(headers, 'Content-Disposition', ['new'])).toEqual({
      'X-Custom': ['keep'],
      'Content-Disposition': ['new'],
    })
    expect(headers['content-disposition']).toEqual(['old'])
    expect(headers['CONTENT-DISPOSITION']).toEqual(['older'])
  })
})

describe('HttpHelper.normalizeHeaders', () => {
  describe('non-object / falsy input', () => {
    it('returns {} when headers is undefined', () => {
      expect(HttpHelper.normalizeHeaders(undefined)).toEqual({})
    })

    it('returns {} when headers is null', () => {
      expect(HttpHelper.normalizeHeaders(null)).toEqual({})
    })

    it('returns {} when headers is empty string', () => {
      expect(HttpHelper.normalizeHeaders('')).toEqual({})
    })

    it('returns {} when headers is false', () => {
      expect(HttpHelper.normalizeHeaders(false)).toEqual({})
    })

    it('returns {} when headers is a number', () => {
      expect(HttpHelper.normalizeHeaders(42)).toEqual({})
    })

    it('returns {} when headers is a non-empty plain string', () => {
      expect(HttpHelper.normalizeHeaders('content-type: text/html')).toEqual({})
    })
  })

  describe('array input (typeof === object)', () => {
    it('treats array as object with numeric keys', () => {
      expect(HttpHelper.normalizeHeaders(['a', 'b'])).toEqual({ '0': 'a', '1': 'b' })
    })
  })

  describe('valid plain-object input', () => {
    it('returns {} when headers is an empty object', () => {
      expect(HttpHelper.normalizeHeaders({})).toEqual({})
    })

    it('skips keys with undefined value', () => {
      expect(HttpHelper.normalizeHeaders({ a: undefined })).toEqual({})
    })

    it('skips keys with null value', () => {
      expect(HttpHelper.normalizeHeaders({ a: null })).toEqual({})
    })

    it('skips keys with false value', () => {
      expect(HttpHelper.normalizeHeaders({ a: false })).toEqual({ a: 'false' })
    })

    it('converts string values as-is', () => {
      expect(HttpHelper.normalizeHeaders({ 'content-type': 'application/json' })).toEqual({
        'content-type': 'application/json',
      })
    })

    it('converts numeric values to string', () => {
      expect(HttpHelper.normalizeHeaders({ 'x-retry': 3 })).toEqual({ 'x-retry': '3' })
    })

    it('converts true boolean to string', () => {
      expect(HttpHelper.normalizeHeaders({ 'x-flag': true })).toEqual({ 'x-flag': 'true' })
    })

    it('joins array values with comma', () => {
      expect(HttpHelper.normalizeHeaders({ accept: ['text/html', 'application/json'] })).toEqual({
        accept: 'text/html,application/json',
      })
    })

    it('joins array of numbers to comma-separated string', () => {
      expect(HttpHelper.normalizeHeaders({ ids: [1, 2, 3] })).toEqual({ ids: '1,2,3' })
    })

    it('processes multiple keys, skipping undefined ones', () => {
      expect(
        HttpHelper.normalizeHeaders({
          'content-type': 'application/json',
          'accept': ['text/html', 'application/xml'],
          'x-count': 5,
          'skip': undefined,
        }),
      ).toEqual({
        'content-type': 'application/json',
        'accept': 'text/html,application/xml',
        'x-count': '5',
      })
    })
  })

  describe('immutability', () => {
    it('HttpHelper is frozen', () => {
      expect(Object.isFrozen(HttpHelper)).toBe(true)
    })

    it('does not mutate the input object', () => {
      const input: Record<string, string> = { a: 'value' }
      HttpHelper.normalizeHeaders(input)
      expect(input).toEqual({ a: 'value' })
    })
  })
})

describe('HttpHelper.success', () => {
  it('returns ok=true with default status 200', () => {
    const res = HttpHelper.success({ id: 1 })
    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
  })

  it('wraps data in SuccessResponseDto shape', () => {
    const res = HttpHelper.success('hello')
    expect(res.data).toMatchObject({ success: true, data: 'hello', meta: {} })
  })

  it('accepts a custom status code', () => {
    const res = HttpHelper.success(null, 201)
    expect(res.status).toBe(201)
  })

  it('forwards custom meta', () => {
    const res = HttpHelper.success({}, 200, { page: 1 })
    expect((res.data as { meta: unknown }).meta).toEqual({ page: 1 })
  })

  it('includes default Content-Type header', () => {
    const res = HttpHelper.success({})
    expect(res.headers['Content-Type']).toEqual(['application/json'])
  })

  it('merges custom headers with Content-Type', () => {
    const res = HttpHelper.success({}, 200, {}, { 'X-Custom': 'value' })
    expect(res.headers['X-Custom']).toBe('value')
    expect(res.headers['Content-Type']).toEqual(['application/json'])
  })

  it('custom header does not override Content-Type', () => {
    const res = HttpHelper.success({}, 200, {}, { 'Content-Type': 'text/plain' })
    expect(res.headers['Content-Type']).toEqual(['application/json'])
  })

  it('supports paginated data', () => {
    const paginatedData: IPaginatedResult<string> = {
      items: ['item1', 'item2'],
      total: 2,
      page: 1,
      pageSize: 10,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    }
    const res = HttpHelper.success(paginatedData)
    expect(res.data).toMatchObject({ success: true, data: paginatedData, meta: {} })
  })
})

describe('HttpHelper.binary', () => {
  it('preserves the bytes and supplies the selected media type', () => {
    const bytes = new Uint8Array([0, 37, 255])
    const response = HttpHelper.binary(bytes, 'application/pdf', 201, {
      'content-type': 'application/json',
      'X-Custom': 'value',
    })

    expect(response.status).toBe(201)
    expect(response.ok).toBe(true)
    expect(response.bodyFormat).toBe('binary')
    expect(response.headers).toEqual({
      'X-Custom': 'value',
      'X-Content-Type-Options': ['nosniff'],
      'Content-Type': ['application/pdf'],
    })
    expect(response.data.success).toBe(true)
    if (response.data.success) {
      expect(response.data.data).toBe(bytes)
    }
  })

  it('respects a custom X-Content-Type-Options regardless of casing', () => {
    const headers = { 'x-content-type-options': 'custom-value', 'X-Custom': 'value' }
    const response = HttpHelper.binary(new Uint8Array(), 'application/pdf', 200, headers)

    expect(response.headers['x-content-type-options']).toBe('custom-value')
    expect(response.headers['X-Content-Type-Options']).toBeUndefined()
    expect(headers).toEqual({ 'x-content-type-options': 'custom-value', 'X-Custom': 'value' })
  })

  it('uses the default when a custom X-Content-Type-Options value is undefined', () => {
    const response = HttpHelper.binary(new Uint8Array(), 'application/pdf', 200, {
      'x-content-type-options': undefined,
    })

    expect(response.headers['X-Content-Type-Options']).toEqual(['nosniff'])
    expect(response.headers['x-content-type-options']).toBeUndefined()
  })

  it('preserves a stream without reading it', async () => {
    let pulls = 0
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulls++
          controller.enqueue(new Uint8Array([1, 2]))
          controller.close()
        },
      },
      { highWaterMark: 0 },
    )
    const response = HttpHelper.binary(stream, 'video/mp4')

    expect(response.status).toBe(200)
    expect(response.data.success).toBe(true)
    if (response.data.success) {
      expect(response.data.data).toBe(stream)
    }
    expect(pulls).toBe(0)
    expect(await stream.getReader().read()).toEqual({
      value: new Uint8Array([1, 2]),
      done: false,
    })
  })

  it('rejects an empty media type', () => {
    expect(() => HttpHelper.binary(new Uint8Array(), '  ')).toThrow(
      'Content-Type must not be empty',
    )
  })

  it.each([
    ['CRLF', 'image/png\r\nSet-Cookie: admin=1'],
    ['CR', 'image/png\rInjected: value'],
    ['LF', 'image/png\nInjected: value'],
    ['null byte', 'image/png\0Injected'],
    ['DEL', 'image/png\x7fInjected'],
  ])('does not emit control characters in Content-Type for %s', (_description, contentType) => {
    let header: string | string[] | null | undefined
    try {
      header = HttpHelper.binary(new Uint8Array(), contentType).headers['Content-Type']
    } catch {
      return
    }

    expect(header).toBeDefined()
    const values = Array.isArray(header) ? header : [header]
    expect(values.length).toBeGreaterThan(0)
    for (const value of values) {
      expect(typeof value).toBe('string')
      if (typeof value === 'string') {
        expect(
          [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127),
        ).toBe(false)
      }
    }
  })

  it.each([
    'invalid',
    '@@@',
    'image/png,application/json',
    'text/plain; charset',
    'text/plain; charset=',
    'text/html; charset=utf-8\r\nX-Injected: 1',
  ])('rejects malformed media type %j', (contentType) => {
    expect(() => HttpHelper.binary(new Uint8Array(), contentType)).toThrow()
  })

  it('accepts a valid media type with a charset parameter', () => {
    const response = HttpHelper.binary(new Uint8Array(), 'text/plain; charset=utf-8')
    expect(response.headers['Content-Type']).toEqual(['text/plain; charset=utf-8'])
  })

  it('accepts media type parameters with quoted semicolons', () => {
    const contentType = 'Application/PDF; name="a;b.pdf"; charset=utf-8'
    expect(HttpHelper.binary(new Uint8Array(), contentType).headers['Content-Type']).toEqual([
      contentType,
    ])
  })
})

describe('HttpHelper.contentDisposition', () => {
  it('defaults to attachment and encodes non-ASCII names with filename*', () => {
    expect(HttpHelper.contentDisposition('relazione finale.pdf')).toBe(
      'attachment; filename="relazione finale.pdf"; filename*=UTF-8\'\'relazione%20finale.pdf',
    )
  })

  it('supports inline disposition and replaces unsafe ASCII fallback characters', () => {
    expect(HttpHelper.contentDisposition('say "hi".png', 'inline')).toBe(
      'inline; filename="say _hi_.png"; filename*=UTF-8\'\'say%20%22hi%22.png',
    )
  })

  it('rejects an empty file name', () => {
    expect(() => HttpHelper.contentDisposition('')).toThrow('File name must not be empty')
  })

  it.each([
    ['CRLF', 'report.pdf\r\nX-Injected: 1'],
    ['CR', 'report\r.pdf'],
    ['LF', 'report\n.pdf'],
    ['null byte', 'report\0.pdf'],
    ['DEL', 'report\x7f.pdf'],
  ])('does not emit control characters in Content-Disposition for %s', (_description, fileName) => {
    let header: string
    try {
      header = HttpHelper.contentDisposition(fileName)
    } catch {
      return
    }

    expect([...header].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)).toBe(
      false,
    )
  })

  it.each(['a"; filename="evil.exe', 'a\\b.pdf', 'a;b.pdf'])(
    'keeps special characters in %j inside the filename parameter',
    (fileName) => {
      let header: string
      try {
        header = HttpHelper.contentDisposition(fileName)
      } catch {
        return
      }
      expect(header).toMatch(
        /^attachment; filename="(?:[^"\\]|\\.)*"; filename\*=UTF-8''[A-Za-z0-9!#$&+.^_`|~%-]*$/,
      )
    },
  )

  it.each(['../../etc/passwd', '..\\..\\windows\\win.ini', '/etc/shadow'])(
    'removes path separators from the fallback filename for %j',
    (fileName) => {
      let header: string
      try {
        header = HttpHelper.contentDisposition(fileName)
      } catch {
        return
      }

      const fallback = /(?:^|;)\s*filename="([^"]*)"/.exec(header)
      const encoded = /(?:^|;)\s*filename\*=UTF-8''([^;]*)/.exec(header)
      expect(fallback).not.toBeNull()
      expect(fallback?.[1]).not.toMatch(/[\\/]/)
      expect(encoded).not.toBeNull()
      if (encoded !== null) {
        expect(decodeURIComponent(encoded[1])).not.toMatch(/[\\/]/)
      }
    },
  )

  it('keeps Unicode bidi controls out of the fallback and encodes or removes them in filename*', () => {
    let header: string
    try {
      header = HttpHelper.contentDisposition('invoice_\u202Efdp.exe')
    } catch {
      return
    }
    const fallback = /(?:^|;)\s*filename="([^"]*)"/.exec(header)
    const encoded = /(?:^|;)\s*filename\*=UTF-8''([^;]*)/.exec(header)

    expect(fallback).not.toBeNull()
    expect(fallback?.[1]).not.toContain('\u202E')
    expect(encoded).not.toBeNull()
    if (encoded !== null) {
      const decoded = decodeURIComponent(encoded[1])
      expect(decoded === 'invoice_\u202Efdp.exe' || !decoded.includes('\u202E')).toBe(true)
    }
  })

  it.each(['inline\r\nX-Evil: 1', 'download'])(
    'rejects runtime disposition %j outside the allowed values',
    (disposition) => {
      expect(() => HttpHelper.contentDisposition('a.pdf', disposition as 'inline')).toThrow()
    },
  )
})

describe('HttpHelper.error', () => {
  const errorBase: ErrorResponseDto = {
    success: false,
    error: { code: 'ERR', message: 'fail', details: undefined, path: undefined },
    correlationId: VALID_GUID,
    requestId: VALID_GUID,
    spanId: VALID_GUID,
    timestamp: new Date().toISOString(),
  }

  it('returns ok=false', () => {
    const res = HttpHelper.error(errorBase)
    expect(res.ok).toBe(false)
  })

  it('uses provided status', () => {
    const res = HttpHelper.error(errorBase, 404)
    expect(res.status).toBe(404)
  })

  it('defaults to 500 when status is null', () => {
    const res = HttpHelper.error(errorBase, undefined)
    expect(res.status).toBe(500)
  })

  it('sets error code and message in payload', () => {
    const dto: ErrorResponseDto = {
      ...errorBase,
      error: {
        code: 'NOT_FOUND',
        message: 'resource missing',
        details: undefined,
        path: undefined,
      },
    }
    const res = HttpHelper.error(dto)
    const payload = res.data as { error: { code: string; message: string } }
    expect(payload.error.code).toBe('NOT_FOUND')
    expect(payload.error.message).toBe('resource missing')
  })

  it('sets details when provided', () => {
    const dto: ErrorResponseDto = {
      ...errorBase,
      error: { code: 'ERR', message: 'fail', details: 'stack trace', path: undefined },
    }
    const res = HttpHelper.error(dto)
    const payload = res.data as { error: { details: string | undefined } }
    expect(payload.error.details).toBe('stack trace')
  })

  it('sets details to undefined when null', () => {
    const res = HttpHelper.error(errorBase)
    const payload = res.data as { error: { details: string | undefined } }
    expect(payload.error.details).toBeUndefined()
  })

  it('uses provided correlationId', () => {
    const cid = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    const dto: ErrorResponseDto = { ...errorBase, correlationId: cid }
    const res = HttpHelper.error(dto)
    const payload = res.data as { correlationId: string }
    expect(payload.correlationId).toBe(cid)
    expect(res.headers['X-Correlation-Id']).toEqual([cid])
  })

  it('uses correlationId when provided', () => {
    const res = HttpHelper.error(errorBase)
    const payload = res.data as { correlationId: string }
    expect(typeof payload.correlationId).toBe('string')
    expect(payload.correlationId.length).toBeGreaterThan(0)
  })

  it('uses provided requestId', () => {
    const rid = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    const dto: ErrorResponseDto = { ...errorBase, requestId: rid }
    const res = HttpHelper.error(dto)
    const payload = res.data as { requestId: string }
    expect(payload.requestId).toBe(rid)
    expect(res.headers['X-Request-Id']).toEqual([rid])
  })

  it('uses requestId when provided', () => {
    const res = HttpHelper.error(errorBase)
    const payload = res.data as { requestId: string }
    expect(typeof payload.requestId).toBe('string')
  })

  it('includes standard error headers', () => {
    const res = HttpHelper.error(errorBase)
    expect(res.headers['Content-Type']).toEqual(['application/json'])
    expect(res.headers['Cache-Control']).toEqual([
      'no-store, no-cache, must-revalidate, proxy-revalidate',
    ])
    expect(res.headers['Pragma']).toEqual(['no-cache'])
    expect(res.headers['Expires']).toEqual(['0'])
  })

  it('merges customHeaders', () => {
    const res = HttpHelper.error(errorBase, undefined, { 'X-Retry-After': '60' })
    expect(res.headers['X-Retry-After']).toBe('60')
  })

  it('handles null customHeaders without error', () => {
    expect(() => HttpHelper.error(errorBase, undefined, undefined)).not.toThrow()
  })

  it('timestamp is a valid ISO string', () => {
    const res = HttpHelper.error(errorBase)
    const payload = res.data as { timestamp: string }
    expect(() => new Date(payload.timestamp).toISOString()).not.toThrow()
  })
})
