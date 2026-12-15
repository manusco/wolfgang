import type { Role } from '../../types';

// One palette per card. All artwork ships together so opening a role never
// fetches a role-specific file.
const colors: Record<Role, string> = {
    WOLF: '#ff997c', VILLAGER: '#ffdb88', WITCH: '#a3e6ba', SEER: '#c4b5fd', HUNTER: '#8dd8ee',
};

export function Emblem({ role }: { role: Role }) {
    return <svg viewBox="0 0 160 112" className="mx-auto w-36 h-24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ color: colors[role] }}>
        <circle cx="80" cy="56" r="52" strokeOpacity=".25" strokeDasharray="1 5" />
        <circle cx="80" cy="56" r="45" strokeOpacity=".48" />
        <circle cx="80" cy="56" r="41" fill="currentColor" fillOpacity=".08" strokeOpacity=".25" />
        <path d="M8 56h18m108 0h18M80 5l4 7-4 7-4-7zM80 93l4 7-4 7-4-7zM25 35v8m-4-4h8m104 32v8m-4-4h8"/>
        {role === 'WOLF' && <g>
            <path fill="#142036" d="M52 24 69 37l11-3 11 3 17-13-3 27 9 14-13-1 4 9-14-2-11 16-11-16-14 2 4-9-13 1 9-14z"/>
            <path d="M59 40l-2-8 9 8m28 0 9-8-2 8M58 54l15 5 7 12 7-12 15-5M60 66l8 1 7 11h10l7-11 8-1"/>
            <path fill="currentColor" d="M64 57l9 3-5 2zm32 0-9 3 5 2zM75 73h10l-5 5z"/>
        </g>}
        {role === 'SEER' && <g>
            <path d="M45 56Q80 14 115 56Q80 98 45 56ZM80 23v6m-20 1 4 6m36-6-4 6M66 79l-3 5m31-5 3 5M80 82v7" />
            <circle cx="80" cy="56" r="17" />
            <path fill="currentColor" d="M80 42 84 52l9 4-9 4-4 10-4-10-9-4 9-4Z" />
        </g>}
        {role === 'VILLAGER' && <g>
            <path d="M63 40h34l-4 7 4 25-5 6H68l-5-6 4-25ZM66 40l6-9h16l6 9M76 30v-5h8v5M64 71h32M68 47h24M52 56h6m44 0h6M54 43l5 4m42 18 5 4M54 69l5-4m42-18 5-4" />
            <path fill="currentColor" d="M80 52c2 6 7 7 5 12q-5 7-10 0c-2-5 3-7 5-12Z"/>
        </g>}
        {role === 'WITCH' && <g>
            <path d="M70 29h20v7H70zM73 36v10c-25 16-16 37 7 37s32-21 7-37V36M60 61q8-6 20 0t20 0"/>
            <path fill="currentColor" fillOpacity=".55" d="M65 64q7-3 15 1t15 1q-2 12-15 12T65 64Z"/>
            <path d="M101 35v12m-6-6h12M60 43v6m-3-3h6"/><circle cx="76" cy="53" r="2"/>
        </g>}
        {role === 'HUNTER' && <g>
            <path d="M67 54 80 50l13 4-3 17-10 13-10-13ZM68 55Q48 48 53 32m17 20Q58 39 63 26m-4 18-11-3m18 4 3-11M92 55q20-7 15-23M90 52q12-13 7-26m4 18 11-3m-18 4-3-11M68 58l-13-4 6 9 8 1m23-6 13-4-6 9-8 1M74 63l3 2m9-2-3 2M77 75h6l-3 3Z"/>
        </g>}
    </svg>;
}
