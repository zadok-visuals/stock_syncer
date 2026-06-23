# Stock Syncer

Multi tenant SaaS platform built to simplify supermarket vendor restocking in Nigeria, connecting supermarkets and vendors on one dual sided subscription system.

## Overview

Stock Syncer solves a real operational problem for Nigerian supermarkets, manual, disconnected restocking workflows between supermarkets and their vendors. The platform brings both sides onto a single system with role based access, subscription billing, and automated trial to paid conversion.

Live demo: https://stock-syncer.visibbu.com

## Features

- Multi tenant architecture supporting multiple supermarkets and vendors on one platform
- Dual sided subscription model, separate billing flows for supermarkets and vendors
- Role based access control across four roles: Super Admin, Supermarket Admin, Supermarket Staff, and Vendor
- 14 day automatic trial with four state account status tracking
- Flutterwave payment integration for subscription billing
- Vendor onboarding workflow, including support for bulk inventory imports from tools like Shopmaster

## Tech Stack

- Frontend: React, TypeScript, Tailwind CSS
- Backend: Node.js, REST APIs
- Payments: Flutterwave
- Hosting: Netlify

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- A Flutterwave account for payment testing

### Installation

1. Clone the repo
   git clone https://github.com/zadok-visuals/stock-syncer.git

2. Install dependencies
   npm install

3. Set up environment variables
   cp .env.example .env
   (add your Flutterwave keys and any database connection strings)

4. Run the development server
   npm run dev

## Roadmap

- Expand vendor onboarding across more Nigerian supermarkets
- Add analytics dashboard for restocking trends
- Improve inventory sync with additional POS providers beyond Shopmaster

## License

This project is proprietary and maintained by VisiBBu Technology.
