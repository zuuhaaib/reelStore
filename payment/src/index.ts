import { createPaymentApp } from './app.ts';

const port = Number(process.env.PORT ?? 4000);
createPaymentApp().listen(port, () => console.log(`Payment service listening on http://localhost:${port}`));
