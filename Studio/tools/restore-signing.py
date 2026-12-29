"""Restore the pinned Studio 4.0 signing files to a new private directory outside Git.
Usage: python tools/restore-signing.py /private/recovery-file /private/new-directory
Requires cryptography and keytool. No credentials are printed or passed via argv.
"""
import base64, hashlib, json, os, subprocess, sys
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

root=Path(__file__).resolve().parents[1]
fingerprint='d639352f83120250b0208d480764307381c2caaee6dc070d148b9854268a9811'
keyfile,destination=map(Path,sys.argv[1:])
if destination.resolve().is_relative_to(root) or (root.parent/'.git').exists() and destination.resolve().is_relative_to(root.parent):
    raise ValueError('Select a private directory outside the repository')
key=base64.b64decode(keyfile.read_bytes().strip(),validate=True)
blob=base64.b64decode((root/'tools/studio40-recovery.aesgcm').read_bytes().strip(),validate=True)
data=json.loads(AESGCM(key).decrypt(blob[:12],blob[12:],fingerprint.encode()))
os.umask(0o077)
destination.mkdir(mode=0o700)
ks=destination/'Poseme-Studio-40.p12'
pw=destination/'Poseme-Studio-40-password.txt'
ks.write_bytes(base64.b64decode(data['keystore']))
pw.write_bytes(base64.b64decode(data['password']))
cert=subprocess.check_output(['keytool','-exportcert','-keystore',ks,'-alias','poseme-studio','-storepass:file',pw])
if hashlib.sha256(cert).hexdigest()!=fingerprint:
    raise ValueError('Unexpected signing certificate')
print('Verified Studio signing certificate',fingerprint)
