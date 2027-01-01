/** The app's own address. Also in app.config.ts. A released app would use an https link instead. */
export const SCHEME = 'whistle-prototype';

const PATTERN = new RegExp(`^${SCHEME}://add/?\\?code=([\\w-]{4,128})$`);

/** What the QR code holds. The phone's own camera app reads it and opens this app. */
export const inviteLink = (code: string) => `${SCHEME}://add?code=${encodeURIComponent(code)}`;

/** The code in a link, or null. Anyone can make a link, so it only ever fills in a field. */
export const codeFrom = (link: string | null | undefined) => link?.match(PATTERN)?.[1] ?? null;
