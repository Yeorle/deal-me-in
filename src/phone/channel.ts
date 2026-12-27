import { gcm } from '@noble/ciphers/aes.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { KEY_LABELS, NONCE_LENGTH, SECRET_LENGTH, SECRET_NAME_LENGTH } from '../../shared/phone';

// The phone's end of the encrypted connection to the app. shared/phone.ts describes it, and
// electron/phone/channel.ts is the other end. The browser has all of this built in, but only
// offers it to pages that came over https.

const toBytes = (text: string) => new TextEncoder().encode(text);

const derive = (secret: Uint8Array, salt: Uint8Array, label: string, length: number) =>
    hkdf(sha256, secret, salt, toBytes(label), length);

// From the address of the page or from the storage, so it can be anything.
export function readSecret(base64url: string): Uint8Array | null {
    try {
        const binary = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
        const secret = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return secret.length === SECRET_LENGTH ? secret : null;
    } catch {
        return null;
    }
}

export class Channel {
    private readonly nonce = crypto.getRandomValues(new Uint8Array(NONCE_LENGTH));
    private keys: { toApp: Uint8Array; toPhone: Uint8Array } | null = null;
    private sent = 0;
    private received = 0;

    constructor(private readonly secret: Uint8Array) {}

    // The first thing to send.
    greeting(): Uint8Array<ArrayBuffer> {
        const name = derive(this.secret, new Uint8Array(), KEY_LABELS.name, SECRET_NAME_LENGTH);
        return new Uint8Array([...name, ...this.nonce]);
    }

    get isReady() {
        return this.keys !== null;
    }

    // The answer to the greeting. From now on everything is encrypted.
    start(appNonce: Uint8Array) {
        if (appNonce.length !== NONCE_LENGTH) throw new Error('Not the answer to a greeting');
        const salt = new Uint8Array([...this.nonce, ...appNonce]);
        this.keys = {
            toApp: derive(this.secret, salt, KEY_LABELS.toApp, 32),
            toPhone: derive(this.secret, salt, KEY_LABELS.toPhone, 32),
        };
    }

    seal(text: string): Uint8Array<ArrayBuffer> {
        return new Uint8Array(gcm(this.keys!.toApp, messageNonce(this.sent++)).encrypt(toBytes(text)));
    }

    // Throws unless the app sent exactly this as its next message.
    open(message: Uint8Array): string {
        return new TextDecoder().decode(gcm(this.keys!.toPhone, messageNonce(this.received++)).decrypt(message));
    }
}

function messageNonce(n: number): Uint8Array {
    const nonce = new Uint8Array(12);
    new DataView(nonce.buffer).setBigUint64(4, BigInt(n));
    return nonce;
}
