import React, { useRef } from 'react';
import Button from './Button';

interface FilePickerProps {
    label: string;
    accept: string;
    onPick: (file: File) => void;
    buttonRef?: React.Ref<HTMLButtonElement>;
}

// The browser's own file field follows the language of the system, not of the app.
const FilePicker: React.FC<FilePickerProps> = ({ label, accept, onPick, buttonRef }) => {
    const ref = useRef<HTMLInputElement>(null);
    return (
        <>
            <input
                ref={ref}
                type="file"
                accept={accept}
                hidden
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ''; // picking the same file again counts as well
                    if (file) onPick(file);
                }}
            />
            <Button ref={buttonRef} size="sm" onClick={() => ref.current!.click()}>
                {label}
            </Button>
        </>
    );
};

export default FilePicker;
