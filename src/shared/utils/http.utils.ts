import { STATUS_CODES } from '../constants/error.constants'
import type {
  BinaryResponseBody,
  ContentDisposition,
  Dictionary,
  ErrorResponseDto,
  HttpHeaders,
  IPaginatedResult,
  Optional,
  ResponseDto,
  SuccessResponseDto,
} from '../types/index'
import { DateHelper } from './date.utils'
import { Guards } from './guards.utils'
import { StringHelper } from './string.utils'

/**
 * @description Signals that a request body exceeds its configured byte limit.
 */
export class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds the configured byte limit')
    this.name = 'PayloadTooLargeError'
  }
}

/**
 * @description This module provides utility functions for handling HTTP-related tasks, such as normalizing HTTP headers. It includes a single function, `normalizeHeaders`, which takes an input of unknown type and returns an object with normalized header values. The function ensures that all header values are converted to strings, and if a header value is an array, it joins the elements into a single string separated by commas. This utility is useful for ensuring consistent header formats when working with various HTTP client libraries.

   * 
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js 
   */

/**
 * @description A helper object that provides utility functions for HTTP-related tasks. Currently, it includes a method for normalizing HTTP headers, which ensures that all header values are strings and handles cases where header values may be arrays. This helper can be extended in the future to include additional HTTP-related utilities as needed.

   * 
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js 
   */
export const HttpHelper = Object.freeze({
  /**
   * @description Checks a received byte count or Content-Length against a request-body limit.
   * @param size A non-negative safe integer byte count or a decimal Content-Length.
   * @param maxBodyBytes The non-negative safe integer limit in bytes.
   * @throws {RangeError} If either value is invalid.
   * @throws {PayloadTooLargeError} If the size exceeds the limit.
   */
  assertBodySizeWithinLimit(size: number | string, maxBodyBytes: number): void {
    if (!Guards.isNumber(maxBodyBytes) || !Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 0) {
      throw new RangeError('maxBodyBytes must be a non-negative safe integer')
    }

    if (Guards.isString(size)) {
      if (!/^[0-9]+$/.test(size)) throw new RangeError('Content-Length must be a decimal integer')
      if (BigInt(size) > BigInt(maxBodyBytes)) throw new PayloadTooLargeError()
      return
    }

    if (!Guards.isNumber(size) || !Number.isSafeInteger(size) || size < 0) {
      throw new RangeError('Body size must be a non-negative safe integer')
    }
    if (size > maxBodyBytes) throw new PayloadTooLargeError()
  },

  /**
   * @description A function that masks the IP address in the given headers object.
   * @param ip The IP address to mask.
   * @returns The masked IP address.
   */
  maskIp(ip: Optional<string>): Optional<string> {
    if (!Guards.isDefined(ip)) return undefined

    if (ip.includes('.')) {
      const parts = ip.split('.')
      if (parts.length === 4) {
        parts[3] = 'x'
        return parts.join('.')
      }
    }

    if (ip.includes(':')) {
      const parts = ip.split(':')
      if (parts.length > 0) {
        parts[parts.length - 1] = 'x'
        return parts.join(':')
      }
    }

    return ip
  },
  /**
   * @description Normalizes HTTP headers by converting all header values to strings. If a header value is an array, it joins the array elements into a single string separated by commas. This method ensures that the headers are in a consistent format, which can be particularly useful when working with different HTTP client libraries that may represent headers in various ways. If the input headers are not defined or not an object, it returns an empty object.
   * @param headers The input headers to be normalized, which can be of any type. The method checks if the headers are defined and are an object before processing them.
   * @returns An object containing the normalized headers, where each header value is a string. If the input headers were not valid, it returns an empty object.
  
   * 
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js 
   */
  normalizeHeaders(headers: unknown): HttpHeaders {
    if (!Guards.isDefined(headers) || !Guards.isObject(headers)) return {}

    const normalized: HttpHeaders = {}
    for (const [key, value] of Object.entries(headers as Dictionary)) {
      if (!Guards.isDefined(value)) {
        continue
      }

      normalized[key] = Array.isArray(value)
        ? value.map((part) => String(part)).join(',')
        : String(value)
    }

    return normalized
  },
  /**
   * @description Sets a header, replacing all existing case-insensitive matches.
   * @param headers Existing headers.
   * @param name Header name to set.
   * @param value Header value to set.
   * @returns A new header dictionary.
   */
  setHeader<T>(headers: Dictionary<T>, name: string, value: T): Dictionary<T> {
    const filtered = Object.fromEntries(
      Object.entries(headers).filter(([key]) => key.toLowerCase() !== name.toLowerCase()),
    )
    return { ...filtered, [name]: value }
  },
  /**
   * @description Sanitizes the origin URL by parsing it and extracting the origin part. If the URL is not valid or cannot be parsed or does not contain an origin, it returns undefined.
   * @param url The URL to be sanitized.
   * @returns The sanitized origin URL or undefined if the URL is not valid or cannot be parsed or does not contain an origin.
   *
   *
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js
   */
  sanitizeOriginUrl(url: Optional<string>): Optional<string> {
    if (!Guards.isDefined(url)) return undefined
    try {
      const parsed = new URL(url)
      return parsed.origin
    } catch {
      return undefined
    }
  },
  /**
   * @description Generates a standardized successful HTTP response with the provided data, status code, metadata, and custom headers. The response includes a success flag set to true, the data payload, and any additional metadata. The headers include a default 'Content-Type' of 'application/json' along with any custom headers provided.
   * @param data The actual data payload to be included in the successful response. This can be of any type and will be wrapped in a SuccessResponseDto structure.
   * @param status The HTTP status code for the response, defaulting to 200 (OK) if not provided. This allows for flexibility in indicating different types of successful responses (e.g., 201 for created, 204 for no content).
   * @param meta Optional metadata to be included in the response. This can contain additional information relevant to the response, such as pagination details, rate limit information, or any other contextual data that may be useful for clients consuming the API.
   * @param customHeaders Optional custom HTTP headers to be included in the response. This allows for adding any additional headers that may be necessary for specific responses, such as caching directives, custom authentication headers, or other relevant information.
   * @returns A ResponseDto object representing the successful HTTP response, containing the status code, success flag, headers, and data payload structured as a SuccessResponseDto.
  
   * 
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js 
   */
  success<T>(
    data: T | IPaginatedResult<T>,
    status = 200,
    meta: Dictionary = {},
    customHeaders: HttpHeaders = {},
  ): ResponseDto<T> {
    const successPayload: SuccessResponseDto<T> = {
      success: true,
      data,
      meta,
    }

    return {
      status,
      ok: true,
      headers: HttpHelper.setHeader<HttpHeaders[string]>(customHeaders, 'Content-Type', [
        'application/json',
      ]),
      data: successPayload,
    }
  },

  /**
   * @description Builds a Content-Disposition header value with path separators replaced in both filenames. The ASCII `filename` is a fallback; `filename*` uses UTF-8 (RFC 5987).
   * @param fileName Name suggested to the client; must not be empty.
   * @param disposition Whether the browser displays the file inline or downloads it as an attachment.
   * @returns The header value, e.g. `attachment; filename="a_b.pdf"; filename*=UTF-8''a%20b.pdf`.
   *
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js
   */
  contentDisposition(fileName: string, disposition: ContentDisposition = 'attachment'): string {
    Guards.throwIfNullOrEmpty(fileName, 'File name must not be empty')
    if (disposition !== 'inline' && disposition !== 'attachment') {
      throw new Error('Content-Disposition must be inline or attachment')
    }

    const safeName = fileName.replace(/[\\/]/g, '_')
    const asciiName = safeName.replace(/[^\x20-\x7e]|["\\]/g, '_')
    const encodedName = encodeURIComponent(safeName).replace(
      /['()*]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    )

    return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`
  },

  /**
   * @description Creates a binary success response without consuming or copying its body. Adds X-Content-Type-Options: nosniff unless a custom value is provided.
   * @param data Bytes or a Web ReadableStream of bytes to send to the client.
   * @param contentType Media type of the response.
   * @param status HTTP status code, defaulting to 200.
   * @param customHeaders Additional response headers.
   * @returns A response whose binary body is held in the success payload.
   *
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js
   */
  binary(
    data: BinaryResponseBody,
    contentType: string,
    status = 200,
    customHeaders: HttpHeaders = {},
  ): ResponseDto<BinaryResponseBody> {
    Guards.throwIfNullOrEmpty(contentType, 'Content-Type must not be empty')
    if (!HttpHelper.isValidContentType(contentType)) {
      throw new Error('Content-Type must be a valid media type')
    }

    const hasContentTypeOptions = Object.entries(customHeaders).some(
      ([name, value]) => name.toLowerCase() === 'x-content-type-options' && Guards.isDefined(value),
    )
    const safeHeaders = hasContentTypeOptions
      ? customHeaders
      : HttpHelper.setHeader<HttpHeaders[string]>(customHeaders, 'X-Content-Type-Options', [
          'nosniff',
        ])
    const headers = HttpHelper.setHeader<HttpHeaders[string]>(safeHeaders, 'Content-Type', [
      contentType,
    ])
    const response = HttpHelper.success(data, status, {}, headers)

    return {
      ...response,
      bodyFormat: 'binary',
      headers: { ...response.headers, 'Content-Type': [contentType] },
    }
  },

  /**
   * @description Generates a standardized error HTTP response with the provided error details, status code, correlation ID, request ID, timestamp, and custom headers. The response includes a success flag set to false, an error object containing the error code, message, and optional details, as well as metadata such as correlation ID and request ID for tracking purposes. The headers include a default 'Content-Type' of 'application/json' along with any custom headers provided.
   * @param dto An object containing the error details, including the error code, message, optional details, and optional path. This information is structured as an ErrorResponseDto and provides context about the error that occurred.
   * @param status The HTTP status code for the response, defaulting to 500 (Internal Server Error) if not provided. This allows for flexibility in indicating different types of error responses (e.g., 400 for bad request, 404 for not found).
   * @param customHeaders Optional custom HTTP headers to be included in the response. This allows for adding any additional headers that may be necessary for specific error responses, such as caching directives, custom authentication headers, or other relevant information.
   * @returns A ResponseDto object representing the error HTTP response, containing the status code, success flag, headers, and data payload structured as an ErrorResponseDto.
  
   * 
   * @author Xeno
   * @version 1.0.0
   * @since 2025-09-30
   * @link https://github.com/xeno-js/xeno-js 
   */
  error<T>(
    dto: ErrorResponseDto,
    status: Optional<number> = STATUS_CODES.INTERNAL_SERVER_ERROR,
    customHeaders: Optional<HttpHeaders> = undefined,
  ): ResponseDto<T> {
    const errorPayload: ErrorResponseDto = {
      success: false,
      error: {
        code: dto.error.code,
        message: dto.error.message,
        details: dto.error.details,
        path: dto.error.path,
      },
      correlationId: dto.correlationId,
      requestId: dto.requestId,
      spanId: dto.spanId,
      timestamp: DateHelper.toISOString(new Date()),
    }

    const defaultHeaders: HttpHeaders = {
      'Content-Type': ['application/json'],
      'X-Correlation-Id': [dto.correlationId],
      'X-Request-Id': [dto.requestId],
      'X-Span-Id': [dto.spanId ?? ''],
      'Cache-Control': ['no-store, no-cache, must-revalidate, proxy-revalidate'],
      'Pragma': ['no-cache'],
      'Expires': ['0'],
    }

    const headers = Object.entries(customHeaders ?? {}).reduce<HttpHeaders>(
      (acc, [key, value]) => HttpHelper.setHeader(acc, key, value),
      defaultHeaders,
    )

    return {
      status,
      ok: false,
      headers,
      data: errorPayload,
    }
  },
  /**
   * @description Parse cookies from a cookie header
   * @param cookieHeader The cookie header to parse
   * @returns A dictionary of cookies
   */
  parseCookies(cookieHeader: Optional<string>): Dictionary<string> {
    if (!Guards.isDefined(cookieHeader) || Guards.isNullOrEmpty(cookieHeader)) return {}

    const cookies: Dictionary<string> = {}
    for (const rawCookie of cookieHeader.split(';')) {
      const separatorIndex = rawCookie.indexOf('=')

      if (separatorIndex === -1) {
        const name = rawCookie.trim()
        if (!Guards.isNullOrEmpty(name)) cookies[name] = ''
        continue
      }

      const name = rawCookie.slice(0, separatorIndex).trim()
      if (Guards.isNullOrEmpty(name)) continue
      const value = rawCookie.slice(separatorIndex + 1).trim()

      try {
        cookies[name] = decodeURIComponent(value)
      } catch {
        cookies[name] = value
      }
    }
    return cookies
  },
  /**
   * @description Parse a URL string and return a URL object.
   * @param url The URL string to parse.
   * @param fallbackHost The host to use if the URL string is not valid.
   * @returns The URL object.
   */
  parseSafeUrl(url: string, fallbackHost = 'http://localhost'): URL {
    try {
      return new URL(url)
    } catch {
      return new URL(url, fallbackHost)
    }
  },
  /**
   * @description Parse the body of a request.
   * @param method The HTTP method of the request.
   * @param rawBody The raw body of the request.
   * @returns The parsed body of the request.
   */
  parseBody(method: Optional<string>, rawBody: unknown): Optional<BodyInit> {
    if (
      !Guards.isDefined(method) ||
      !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase()) ||
      !Guards.isDefined(rawBody)
    ) {
      return undefined
    }

    if (
      Guards.isString(rawBody) ||
      rawBody instanceof Blob ||
      rawBody instanceof ArrayBuffer ||
      ArrayBuffer.isView(rawBody) ||
      rawBody instanceof URLSearchParams ||
      rawBody instanceof FormData
    ) {
      return rawBody as BodyInit
    }

    if (Guards.isObject(rawBody)) {
      return StringHelper.safeStringify(rawBody)
    }

    return String(rawBody)
  },

  resolveFormatIndicator(
    acceptHeader: Optional<string>,
    contentTypeHeader: Optional<string>,
  ): string {
    const fromAccept = this.normalizeMediaType(acceptHeader, true)
    if (Guards.isDefined(fromAccept)) return fromAccept

    const fromContentType = this.normalizeMediaType(contentTypeHeader, false)
    if (Guards.isDefined(fromContentType)) return fromContentType

    return 'application/json'
  },

  normalizeMediaType(value: Optional<string>, fromAccept: boolean): Optional<string> {
    if (Guards.isNullOrEmpty(value)) return undefined

    const firstCandidate = value.split(',')[0]?.trim()
    if (Guards.isNullOrEmpty(firstCandidate)) return undefined

    const mediaType = firstCandidate.split(';')[0]?.trim().toLowerCase()
    if (Guards.isNullOrEmpty(mediaType)) return undefined
    if (fromAccept && mediaType === '*/*') return undefined

    if (!this.isValidMediaType(mediaType)) return undefined

    return mediaType
  },

  isValidMediaType(mediaType: string): boolean {
    return /^[!#$%&'*+\-.^_`|~0-9a-z]+\/[!#$%&'*+\-.^_`|~0-9a-z]+$/.test(mediaType)
  },

  /**
   * @description Validates a Content-Type including optional token or quoted parameters.
   * @param contentType The complete Content-Type header value.
   * @returns True if the header contains a media type and valid parameters without control characters.
   */
  isValidContentType(contentType: string): boolean {
    if ([...contentType].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
      return false
    }

    const separator = contentType.indexOf(';')
    const mediaType = (separator === -1 ? contentType : contentType.slice(0, separator)).trim()
    if (!HttpHelper.isValidMediaType(mediaType.toLowerCase())) return false

    const parameters = separator === -1 ? '' : contentType.slice(separator)
    return /^(?: *; *[!#$%&'*+\-.^_`|~0-9A-Za-z]+ *= *(?:[!#$%&'*+\-.^_`|~0-9A-Za-z]+|"(?:[\x20-\x21\x23-\x5b\x5d-\x7e]|\\[\x20-\x7e])*"))* *$/.test(
      parameters,
    )
  },
} as const)
