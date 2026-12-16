export interface ApiResponse<T> {
  StatusCode: number
  IsSuccess: boolean
  ErrorMessage: string[]
  Result: T
}

export interface PaginatedResult<T> {
  count: number
  page: number
  page_size: number
  total_pages: number
  next: string | null
  previous: string | null
  items: T[]
}

export class ApiClientError extends Error {
  statusCode: number
  errors: string[]
  result: unknown

  constructor(statusCode: number, errors: string[], result: unknown = null) {
    super(errors[0] || 'An unexpected error occurred.')
    this.name = 'ApiClientError'
    this.statusCode = statusCode
    this.errors = errors
    this.result = result
  }
}
