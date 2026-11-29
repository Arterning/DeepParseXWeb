const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://172.16.1.16:8001"

interface LoginResponse {
  code?: number
  msg?: string
  detail?: string
  data?: { access_token?: string }
  access_token?: string
}

export async function login(username: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, captcha: "" }),
  })
  const result = (await response.json()) as LoginResponse
  if (!response.ok || (result.code && result.code !== 200)) {
    throw new Error(result.msg || result.detail || "登录失败，请检查账号和密码后重试。")
  }

  const token = result.data?.access_token ?? result.access_token
  if (!token) throw new Error("登录响应中没有 access_token。")
  return token
}
