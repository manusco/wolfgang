// Use the original local files on static hosts and in development.
export function artwork(file: string, width: 64 | 256) {
    const host = location.hostname;
    if (host !== 'wolfgang.23moments.com' && !host.endsWith('.vercel.app')) return file;
    return '/_vercel/image?url=' + encodeURIComponent(file) + '&w=' + width + '&q=85';
}
