// API Response types for consistent response structure

// Base API response interface
export interface BaseApiResponse {
  success: boolean;
  timestamp?: string;
  requestId?: string;
}

// Success response interface
export interface ApiSuccessResponse<T = any> extends BaseApiResponse {
  success: true;
  data: T;
  message?: string;
}

// Error response interface
export interface ApiErrorResponse extends BaseApiResponse {
  success: false;
  error: string;
  message?: string;
  details?: string[] | Record<string, any>;
  code?: string;
}

// Union type for all API responses
export type ApiResponse<T = any> = ApiSuccessResponse<T> | ApiErrorResponse;

// Pagination interface
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Paginated response interface
export interface PaginatedApiResponse<T = any> extends ApiSuccessResponse<T[]> {
  pagination: PaginationMeta;
}

// Validation error details
export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}

// Rate limit information
export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetTime: number;
  retryAfter?: number;
}

// API response with rate limit info
export type RateLimitedResponse<T = any> = ApiResponse<T> & {
  rateLimit?: RateLimitInfo;
};

// Export utility type for creating typed responses
export type TypedApiResponse<T> = Promise<ApiResponse<T>>;

