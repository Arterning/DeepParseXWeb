export const TOKEN_KEY = "lda-access-token"
export const REMEMBERED_USERNAME_KEY = "lda-remembered-username"

export function hasAccessToken() {
  return Boolean(localStorage.getItem(TOKEN_KEY))
}
