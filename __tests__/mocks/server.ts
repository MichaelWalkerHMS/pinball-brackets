import { setupServer } from 'msw/node'

// Each test adds the responses it needs with server.use()
export const server = setupServer()
