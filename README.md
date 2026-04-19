# Secure File Encryptor

A clean, client-side web app to encrypt and decrypt files directly in your browser using the Web Crypto API.

## Highlights

- 100% local processing (no backend, no server upload)
- AES-GCM encryption
- PBKDF2 (SHA-256) key derivation
- Random salt and IV per encrypted file
- Drag-and-drop upload + click upload
- Password strength indicator and confirm-password flow
- Staged progress messages during encryption/decryption
- Compatibility with both legacy and current encrypted file formats
- PWA-ready with offline caching support
- Glass-style premium UI with smooth animations

## Tech Stack

- HTML
- CSS
- Vanilla JavaScript
- Web Crypto API (SubtleCrypto)

## Project Structure

- `index.html` - UI structure
- `style.css` - visual design, glassmorphism, animations, responsive layout
- `app.js` - DOM logic, UX behavior, validation, event handling
- `crypto.js` - encryption/decryption logic and payload format handling
- `manifest.webmanifest` - PWA manifest
- `sw.js` - service worker for offline asset caching

## How It Works

### Encrypt

1. Select or drag a file.
2. Enter password and confirm it.
3. Key is derived using PBKDF2.
4. File is encrypted with AES-GCM using a random IV.
5. Encrypted package is downloaded as `.enc`.

### Decrypt

1. Select encrypted file.
2. Enter the same password used during encryption.
3. Key is re-derived with stored salt.
4. AES-GCM decrypts the payload.
5. Original file is downloaded.

## Security Notes

- Passwords are never stored.
- Sensitive data is not logged.
- `crypto.getRandomValues` is used for salt and IV generation.
- Decryption fails safely on wrong password or corrupted payload.

## Encrypted File Format

Current format supports metadata and versioning while keeping backward compatibility.

- Header (magic)
- Salt
- IV
- Original filename
- Metadata (current format)
- Ciphertext

## Run Locally

Open `index.html` in any modern browser with Web Crypto support.

Recommended browsers:

- Chrome (latest)
- Edge (latest)
- Firefox (latest)
- Safari (latest)

## Accessibility and UX

- Keyboard-accessible upload zone
- Live status messaging (`aria-live`)
- Clear success/error/warning states
- Reduced-motion support via media query

## Author

Built by Anamika Maurya (@codebyanamika, she/her)
