/**
 * The shapes every AgroMart API response follows.
 *
 *   success:  { "success": true,  "message": "...", "data": { ... } }
 *   failure:  { "success": false, "message": "...", "errors": [{ "field", "message" }] }
 *
 * `errors` is only present for validation failures (HTTP 400).
 */
export interface ApiSuccess<TData> {
  success: true;
  message: string;
  data: TData;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  message: string;
  errors?: FieldError[];
}

/** The three roles the backend knows. The role always comes from the server. */
export type UserRole = 'FARMER' | 'SHOP_OWNER' | 'SUPER_ADMIN';
