// The address of the friends server. The same address has to be in the Content-Security-Policy of index.html.
export const SERVER = 'https://reps-friends.example.workers.dev';
/** Whether the friends server is online yet. Until then, nothing about friends is shown. */
export const OPEN = !SERVER.includes('.example.');
