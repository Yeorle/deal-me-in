import crypto from 'node:crypto';
import { KEY_LABELS, NONCE_LENGTH, SECRET_LENGTH, SECRET_NAME_LENGTH } from '../../shared/phone';

// The app's end of an encrypted connection to a phone. shared/phone.ts describes it, and
// src/phone/channel.ts is the other end.

const ALGORITHM = 'aes-256-gcm'; // ChaCha20 would be faster on a phone, but Electron does not have it
const TAG_LENGTH = 16;

const derive = (secret: Buffer, salt: Uint8Array, label: string, length: number) =>
    Buffer.from(crypto.hkdfSync('sha256', secret, salt, label, length));

export const newSecret = () => crypto.randomBytes(SECRET_LENGTH);

// What a phone calls its secret before anything is encrypted. It says nothing about the secret.
export const nameOfSecret = (secret: Buffer): string =>
    derive(secret, new Uint8Array(), KEY_LABELS.name, SECRET_NAME_LENGTH).toString('hex');

// The first message of a phone. Null if it is something else.
export function readGreeting(message: Buffer): { secretName: string; phoneNonce: Buffer } | null {
    if (message.length !== SECRET_NAME_LENGTH + NONCE_LENGTH) return null;
    return {
        secretName: message.subarray(0, SECRET_NAME_LENGTH).toString('hex'),
        phoneNonce: message.subarray(SECRET_NAME_LENGTH),
    };
}

export class Channel {
    // The app's answer to the greeting.
    readonly nonce = crypto.randomBytes(NONCE_LENGTH);
    private readonly keyToPhone: Buffer;
    private readonly keyToApp: Buffer;
    private sent = 0;
    private received = 0;

    constructor(secret: Buffer, phoneNonce: Buffer) {
        const salt = Buffer.concat([phoneNonce, this.nonce]);
        this.keyToPhone = derive(secret, salt, KEY_LABELS.toPhone, 32);
        this.keyToApp = derive(secret, salt, KEY_LABELS.toApp, 32);
    }

    seal(text: string): Buffer {
        const cipher = crypto.createCipheriv(ALGORITHM, this.keyToPhone, messageNonce(this.sent++), {
            authTagLength: TAG_LENGTH,
        });
        return Buffer.concat([cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]);
    }

    // Throws unless the phone with this secret sent exactly this as its next message.
    open(message: Buffer): string {
        if (message.length < TAG_LENGTH) throw new Error('Too short');
        const decipher = crypto.createDecipheriv(ALGORITHM, this.keyToApp, messageNonce(this.received++), {
            authTagLength: TAG_LENGTH,
        });
        decipher.setAuthTag(message.subarray(-TAG_LENGTH));
        return Buffer.concat([decipher.update(message.subarray(0, -TAG_LENGTH)), decipher.final()]).toString('utf8');
    }
}

function messageNonce(n: number): Buffer {
    const nonce = Buffer.alloc(12);
    nonce.writeBigUInt64BE(BigInt(n), 4);
    return nonce;
}
