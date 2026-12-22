/**
 * The session itself lives in httpOnly cookies set by the server — page
 * scripts can't read them, by design. Only the signed-in user's public
 * profile (id, username, role) is kept here, to render the UI.
 */
const USER_KEY = "user";

// Older versions stored raw JWTs in localStorage; wipe them on load.
try {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("currentQrToken");
} catch {
  /* storage unavailable */
}

export const getUser = (): any => {
  try {
    const user = localStorage.getItem(USER_KEY);
    return user ? JSON.parse(user) : null;
  } catch {
    return null;
  }
};

export const setUser = (user: any) => {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearUser = () => {
  localStorage.removeItem(USER_KEY);
};
