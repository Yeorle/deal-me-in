import React, { useRef } from 'react';
import type { ProjectorView } from '../../../shared/types';
import { useFocusRescue } from '../../hooks/useFocusRescue';
import { useProjectorView } from '../../hooks/useProjectorView';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Choice from '../../ui/Choice';
import NavIcon from '../../ui/NavIcon';

interface ProjectorButtonsProps {
    run: (action: () => Promise<unknown>) => Promise<boolean>; // shows what went wrong
}

// Opens the projector, and while it is open chooses what it shows.
const ProjectorButtons: React.FC<ProjectorButtonsProps> = ({ run }) => {
    const { t } = useSettings();
    const view = useProjectorView();
    // Opening and closing it replaces the button that was pressed.
    const place = useRef<HTMLDivElement>(null);
    const rescueFocus = useFocusRescue(place);
    const act = async (action: () => Promise<unknown>) => {
        if (await run(action)) rescueFocus();
    };
    return (
        <div ref={place} tabIndex={-1} className="flex items-center [outline-style:none]">
            {view ? (
                <Views view={view} run={run} onClose={() => act(() => window.api.closeProjector())} />
            ) : (
                <Button onClick={() => act(() => window.api.openProjector())}>{t('controlPanel.openProjector')}</Button>
            )}
        </div>
    );
};

interface ViewsProps extends ProjectorButtonsProps {
    view: ProjectorView;
    onClose: () => void;
}

const Views: React.FC<ViewsProps> = ({ view, run, onClose }) => {
    const { t } = useSettings();
    return (
        <>
            <span className="mr-2 text-ink-muted max-[1259px]:hidden" title={t('controlPanel.projectorShows')}>
                <NavIcon name="projector" />
            </span>
            <Choice<ProjectorView>
                isNarrow
                label={t('controlPanel.projectorShows')}
                options={[
                    { value: 'clock', label: t('controlPanel.projectorClock') },
                    { value: 'seats', label: t('controlPanel.projectorSeats') },
                ]}
                value={view}
                onChange={(next) => run(() => window.api.setProjectorView(next))}
            />
            <Button
                size="icon"
                variant="quiet"
                className="-ml-1 -mr-2"
                aria-label={t('controlPanel.closeProjector')}
                title={t('controlPanel.closeProjector')}
                onClick={onClose}
            >
                <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="mx-auto h-5 w-5"
                >
                    <path d="M6 6l12 12M18 6L6 18" />
                </svg>
            </Button>
        </>
    );
};

export default ProjectorButtons;
