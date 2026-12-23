// Bos bir port: isletim sistemi secer. Dosyalar kosut calisir; rastgele araliklar cakisip EADDRINUSE veriyordu.
import net from 'node:net';

export const bosPort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
