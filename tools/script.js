function encodeBase64() {
    const input = document.getElementById('base64Input').value;
    const output = document.getElementById('base64Output');

    try {
        const encoded = bytesToBase64(new TextEncoder().encode(input));
        output.value = encoded;
    } catch (error) {
        output.value = 'Error encoding Base64';
    }
}

function decodeBase64() {
    const input = document.getElementById('base64Input').value;
    const output = document.getElementById('base64Output');

    try {
        const bytes = base64ToBytes(input);
        const decoded = new TextDecoder().decode(bytes);
        output.value = decoded;
    } catch (error) {
        output.value = 'Error decoding Base64';
    }
}

const base64Chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes) {
    let output = '';

    for (let i = 0; i < bytes.length; i += 3) {
        const byte1 = bytes[i];
        const hasByte2 = i + 1 < bytes.length;
        const hasByte3 = i + 2 < bytes.length;
        const byte2 = hasByte2 ? bytes[i + 1] : 0;
        const byte3 = hasByte3 ? bytes[i + 2] : 0;

        const enc1 = byte1 >> 2;
        const enc2 = ((byte1 & 3) << 4) | (byte2 >> 4);
        const enc3 = ((byte2 & 15) << 2) | (byte3 >> 6);
        const enc4 = byte3 & 63;

        output += base64Chars.charAt(enc1);
        output += base64Chars.charAt(enc2);
        output += hasByte2 ? base64Chars.charAt(enc3) : '=';
        output += hasByte3 ? base64Chars.charAt(enc4) : '=';
    }

    return output;
}

function base64ToBytes(input) {
    const normalizedInput = input.replace(/\s+/g, '');

    if (
        normalizedInput.length === 0 ||
        normalizedInput.length % 4 !== 0 ||
        /[^A-Za-z0-9+/=]/.test(normalizedInput)
    ) {
        throw new Error('Invalid Base64 input');
    }

    const bytes = [];

    for (let i = 0; i < normalizedInput.length; i += 4) {
        const char1 = normalizedInput.charAt(i);
        const char2 = normalizedInput.charAt(i + 1);
        const char3 = normalizedInput.charAt(i + 2);
        const char4 = normalizedInput.charAt(i + 3);

        const enc1 = base64Chars.indexOf(char1);
        const enc2 = base64Chars.indexOf(char2);
        const enc3 = char3 === '=' ? 64 : base64Chars.indexOf(char3);
        const enc4 = char4 === '=' ? 64 : base64Chars.indexOf(char4);

        if (enc1 < 0 || enc2 < 0 || enc3 < 0 || enc4 < 0) {
            throw new Error('Invalid Base64 input');
        }

        const byte1 = (enc1 << 2) | (enc2 >> 4);
        bytes.push(byte1);

        if (enc3 !== 64) {
            const byte2 = ((enc2 & 15) << 4) | (enc3 >> 2);
            bytes.push(byte2);
        }

        if (enc4 !== 64) {
            const byte3 = ((enc3 & 3) << 6) | enc4;
            bytes.push(byte3);
        }
    }

    return new Uint8Array(bytes);
}

function convertTimestamp() {
    const input = document.getElementById('timestampInput').value.trim();
    const output = document.getElementById('dateTimeOutput');
    output.innerHTML = '';
    
    let date;
    if (!isNaN(Date.parse(input))) {
        date = new Date(Date.parse(input));
    } else if (/^-?\d+$/.test(input)) {
        const numericValue = BigInt(input);
        switch (true) {
            case numericValue >= 100000000000000000n:
                date = new Date(Number(numericValue / 1000000n));
                outputItem(`Nanoseconds`, date);
                break;
            case numericValue >= 100000000000000n:
                date = new Date(Number(numericValue / 1000n));
                outputItem(`Microseconds`, date);
                break;
            case numericValue >= 100000000000n:
                date = new Date(Number(numericValue));
                outputItem(`Milliseconds (JavaScript)`, date);
                break;
            case numericValue >= 1000000000n:
                date = new Date(Number(numericValue * 1000n));
                outputItem(`Seconds (Unix)`, date);
                break;
            default:
                appendError("Timestamp format not recognized.");
        }
    } else {
        appendError("Input format not recognized.");
    }

    function outputItem(label, date) {
        if (!isNaN(date.getTime())) {
            const el = document.createElement('div');
            el.className = 'output-item';
            el.innerHTML = `<strong>${label}:</strong> ${date.toISOString().replace(/\.\d{3}Z$/, 'Z')}`;
            output.appendChild(el);
        } else {
            appendError(`Invalid date for ${label}.`);
        }
    }

    function appendError(msg) {
        const el = document.createElement('div');
        el.className = 'status error';
        el.textContent = msg;
        output.appendChild(el);
    }
}
