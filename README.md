# Durak Card Game

A multiplayer Durak card game with AI opponents, built with React, Node.js, and Socket.io.

## Tech Stack

- **Frontend:** React + TypeScript + Vite
- **Backend:** Node.js + TypeScript + Socket.io
- **State:** Zustand (client), Server-authoritative
- **Styling:** Tailwind CSS
- **Animations:** Framer Motion

## Project Structure

```
durak/
├── packages/
│   ├── shared/     # @durak/shared - Game logic & types
│   ├── server/     # @durak/server - Backend
│   └── client/     # @durak/client - React frontend
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm 7+ (for workspaces support)

### Installation

```bash
# Install dependencies
npm install

# Build shared package first
npm run build:shared
```

### Development

```bash
# Start both server and client in development mode
npm run dev

# Or start them separately:
npm run dev:server  # Starts server on port 3001
npm run dev:client  # Starts client on port 5173
```

### Running Tests

```bash
npm test  # Runs tests in shared package
```

## Game Rules

Durak is a Russian card game where the objective is to get rid of all your cards. The last player with cards is the "durak" (fool) and loses the game.

### Basic Rules

1. Each player starts with 6 cards
2. A trump suit is determined by the bottom card of the deck
3. The player with the lowest trump card attacks first
4. The defender must beat each attack card with a higher card of the same suit or any trump
5. If the defender cannot or chooses not to defend, they pick up all cards on the table
6. After each round, players draw cards to replenish to 6 (attacker first)
7. When the deck is empty, players play until someone runs out of cards

### Game Variants

- **Classic:** Basic Durak rules
- **Podkidnoy (Throw-in):** Other players can add cards matching ranks on the table
- **Perevodnoy (Transfer):** Defender can transfer attack to next player by playing same rank

## AI Difficulty Levels

- **Easy:** Basic rule-based decisions
- **Medium:** Smarter rule-based heuristics
- **Hard:** Monte Carlo Tree Search with 500 iterations
- **Expert:** Monte Carlo Tree Search with 1000 iterations

## License

MIT
