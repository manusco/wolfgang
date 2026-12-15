import { artwork } from '../lib/artwork';

const original = '/logo-small.PNG';

export function WolfMark({ compact = false }: { compact?: boolean }) {
    const size = compact ? 32 : 104;
    const src = artwork(original, compact ? 64 : 256);
    return <img src={src} alt="" width={size} height={size}
        className={compact ? 'h-8 w-8 object-contain' : 'mx-auto h-24 sm:h-28 w-auto drop-shadow-lg'}
        onError={event => {
            if (event.currentTarget.getAttribute('src') !== original) event.currentTarget.src = original;
        }} />;
}
