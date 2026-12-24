import crypto from 'node:crypto';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519', {
	modulusLength: 1024,
});

const jwk = privateKey.export({ format: 'jwk' });

const publicX = jwk.x;
const privateD = jwk.d;

const keyName = crypto.createHash('sha256').update(publicX).digest('hex');

const pubDer = publicKey.export({ type: 'spki', format: 'der' });
const privDer = privateKey.export({ type: 'pkcs8', format: 'der' });

console.log(publicKey.export({ format: 'jwk' }));
console.log(jwk);
console.log('KEY_NAME=%s', keyName);
console.log('PUBLIC=%s', publicX);
console.log('PRIVATE=%s', privateD);
console.log('PUBLIC_KEY=%s', pubDer.toString('base64'));
console.log('PRIVATE_KEY=%s', privDer.toString('base64'));
