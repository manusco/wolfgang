import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { Card } from '../ui/Card';
import { GhostMode } from './GhostMode';
import { Ballot, Recap } from './Ballot';
import type { Action } from '../../lib/phaseService';
import { isProtectedOpening } from '../../lib/gameLogic';

export function NightPhase() {
    const { game, playerId } = useGameStore();
    const { language } = useLanguageStore();
    if (!game || !playerId || !game.players[playerId]) return null;
    const player = game.players[playerId];
    if (!player.isAlive) return <GhostMode game={game} id={playerId} />;
    const de = language === 'de';
    const t = translations[language];
    const { mode, nightActions: night } = game;
    const sprint = mode === 'SURVIVAL_SPRINT';
    const oneShot = mode === 'ONE_SHOT_SEER';
    const opening = isProtectedOpening(game);
    let title: string;
    let hint: string;
    let action: Action;
    let saved: string | null | undefined;
    let receipt: string | undefined;
    let allowHeal = false;
    const pack = Object.values(game.players).filter(p => p.isAlive && p.role === 'WOLF' && p.id !== playerId);

    if (opening && player.role !== 'SEER') {
        const wolf = player.role === 'WOLF';
        title = wolf ? (de ? 'Wer spricht morgen zuerst?' : 'Who speaks first tomorrow?') :
            (de ? 'Wen wählt der Wolf?' : 'Who will the wolf pick?');
        hint = wolf ? (de ? 'Niemand stirbt heute Nacht. Bestimme, wer zuerst spricht. Du darfst dich selbst wählen.' :
            'Nobody dies tonight. Pick the first speaker. You can choose yourself.') :
            (de ? 'Niemand stirbt. Der Wolf bestimmt, wer zuerst spricht, und darf sich selbst wählen. Dein Tipp ist freiwillig.' :
                'Nobody dies. The wolf picks the first speaker and can choose themselves. Your guess is optional.');
        action = wolf ? 'hunt' : 'predict';
        saved = wolf ? night.wolfVotes[playerId] : night.predictions?.[playerId];
        receipt = wolf ? (de ? 'Spricht zuerst.' : 'Speaks first.') : (de ? 'Tipp gespeichert.' : 'Guess saved.');
    } else if (sprint || (player.role === 'WOLF' && !oneShot)) {
        title = de ? 'Wähle ein Ziel' : 'Choose a target';
        hint = sprint ? (de ? 'Alle wählen. Nur die Stimme des geheimen Wolfs zählt.' : 'Everyone chooses. Only the hidden wolf’s pick counts.') :
            mode === 'BLITZ_WOLF' ? (de ? 'Wähle schnell. Sonst trifft es jemanden per Zufall.' : 'Choose quickly. Otherwise a random villager is attacked.') :
            pack.length ? (de ? 'Wähle mit deinem Rudel. Bei Gleichstand scheitert der Angriff.' : 'Vote with your pack. A tie stops the attack.') :
            (de ? 'Wen willst du heute Nacht aus dem Spiel nehmen?' : 'Who should leave the game tonight?');
        action = 'hunt';
        saved = night.wolfVotes[playerId];
    } else if (player.role === 'SEER') {
        title = de ? 'Wessen Seite willst du kennen?' : 'Whose side will you check?';
        hint = oneShot ? (de ? 'Du hast nur eine Prüfung im ganzen Spiel.' : 'You have one check for the entire game.') :
            (de ? 'Prüfe eine Person pro Nacht. Nur du siehst das Ergebnis.' : 'Check one person each night. Only you see the result.');
        action = 'inspect';
        saved = night.seerCheck;
        if (saved) receipt = de ? 'Prüfung gespeichert.' : 'Check saved.';
    } else if (player.role === 'WITCH' && (night.witchSaved || night.witchPoisoned || !night.witchHealUsed || !night.witchPoisonUsed)) {
        title = de ? 'Trank einsetzen?' : 'Use a potion?';
        allowHeal = !night.witchHealUsed;
        hint = [
            allowHeal && (de ? 'Heilen blockiert den Wolfsangriff.' : 'Healing blocks tonight’s wolf attack.'),
            !night.witchPoisonUsed && (de ? 'Wähle einen Namen zum Vergiften.' : 'Pick a name to poison that player.'),
            de ? 'Jeder Trank gilt einmal. Nutze höchstens einen pro Nacht oder warte, um deine Vorräte zu behalten.' :
                'Each potion works once. Use at most one tonight or wait to save what you have.',
        ].filter(Boolean).join(' ');
        action = night.witchPoisonUsed ? 'heal' : 'poison';
        saved = night.witchSaved ? playerId : night.witchPoisoned;
        receipt = night.witchSaved ? (de ? 'Dorf geschützt.' : 'Village protected.') : (de ? 'Gift eingesetzt.' : 'Poison used.');
    } else {
        title = oneShot ? (de ? 'Wer könnte der Wolf sein?' : 'Who might be the wolf?') :
            (de ? 'Wer scheidet heute Nacht aus?' : 'Who will be out by dawn?');
        hint = oneShot ? (de ? 'Nur die Seherin prüft eine Rolle. Niemand stirbt. Dein Tipp ist freiwillig und zählt nicht als Stimme.' :
            'Only the Seer can check a role. Nobody dies. Your optional guess is separate from tomorrow’s vote.') :
            (de ? 'Dein Tipp ist freiwillig und ändert nichts am Spiel. Am Morgen siehst du, ob du richtig lagst.' :
                'Your optional guess won’t affect the game. At dawn you’ll see if you guessed right.');
        action = 'predict';
        saved = night.predictions?.[playerId];
        receipt = de ? 'Tipp gespeichert.' : 'Guess saved.';
    }

    return <Card className="space-y-4 p-4 border-blue-300/25">
        <Recap game={game} id={playerId} />
        <p className="text-sm text-slate-300">{de ? 'Bleib still. Schütze deinen Bildschirm.' : 'Stay quiet. Keep your screen private.'}</p>
        {!saved && <>
            <h2 className="text-xl font-bold text-blue-200">{title}</h2>
            <p>{hint}</p>
            {action === 'hunt' && !sprint && pack.length > 0 && <p className="[overflow-wrap:anywhere]">
                {t.night.yourPack} · <span translate="no">{pack.map(p => p.name).join(', ')}</span>
            </p>}
        </>}
        <Ballot key={game.phaseEndTime} game={game} id={playerId} action={action} saved={saved} receipt={receipt} allowHeal={allowHeal} />
    </Card>;
}
