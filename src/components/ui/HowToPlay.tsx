import { ChevronDown, Eye, Moon, Sun, Trophy } from 'lucide-react';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { Card } from './Card';

export function HowToPlay() {
    const { language } = useLanguageStore();
    const t = translations[language].landing.howToPlay;
    const steps = [
        { icon: Eye, ...t.roles },
        { icon: Moon, title: t.night.title, description: language === 'de'
            ? 'Seid still und folgt den Hinweisen auf eurem Handy. Zu viert bestimmt der Wolf in der ersten Nacht, wer zuerst spricht. Niemand stirbt. Danach jagt der Wolf wie in größeren Runden.'
            : 'Stay quiet and follow your phone. With four players, the wolf picks who speaks first on the opening night. Everyone survives. After that the wolf hunts as in larger groups.' },
        { icon: Sun, ...t.day },
        { icon: Trophy, ...t.victory },
    ];
    return (
        <details className="w-full group">
            <summary className="flex items-center justify-center gap-2 min-h-11 cursor-pointer text-sm font-medium text-slate-100">
                {t.trigger}<ChevronDown aria-hidden className="shrink-0 group-open:rotate-180" size={18} />
            </summary>
            <Card className="mt-2 space-y-4">
                {steps.map(({ icon: Icon, title, description }) => (
                    <section className="flex gap-3" key={title}>
                        <Icon className="mt-1 shrink-0 text-amber-200" size={19} aria-hidden />
                        <div>
                            <h2 className="font-bold">{title}</h2>
                            <p className="text-sm text-slate-200 mt-1 leading-relaxed">{description}</p>
                        </div>
                    </section>
                ))}
            </Card>
        </details>
    );
}
