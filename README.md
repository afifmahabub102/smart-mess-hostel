# Smart Mess & Hostel System

A web-based platform that helps student messes and hostels manage daily meals, bazar expenses, monthly hisab and dues in a transparent and automatic way.

## Problem

In many student messes, meal counts, bazar costs and monthly dues are tracked on paper, WhatsApp or spreadsheets. This leads to calculation mistakes, unclear spending and arguments. Our interviews with mess residents confirmed these problems.

## Key Features

- Role-based access for Super Admin, Mess Manager and Member
- Daily meal on/off with a 9 PM cutoff and live updates for the manager
- Bazar entry, expense tracking, receipt upload and inventory
- Automatic monthly hisab and meal rate calculation
- Debt simplification to settle dues with the fewest transactions
- Bazar planner that predicts the month-end meal rate
- Dispute and complaint system with an audit log
- Hostel module: rooms, seats, seat rent and due tracking
- Multi-mess support with isolated data
- Notifications and reference-based bKash/Nagad payment submissions, plus
  bKash sandbox checkout for monthly hisab and hostel rent (Nagad online
  checkout is deferred pending official integration documentation)
- PDF monthly reports and analytics dashboard
- Installable as a PWA on mobile

## Tech Stack

- Frontend: Next.js (PWA)
- Backend: Node.js, Express, Socket.io, node-cron
- Database: MySQL (main), MongoDB (optional, for logs)
- DevOps: Docker

## Team Members

Member 1 - Riya Rani Dhar 
Member 2 - Aishi Dhali Moon 
Member 3 - Afif Mahbub 
Member 4 - Norin Ignesh Shaina 

## Project Status

Steps 1–11 are implemented. Step 12 (sandbox payment, PDF/PWA, and release
readiness) is in progress; see [the progress notes](./docs/pending_steps.md)
and [the release guide](./docs/RELEASE.md). Gateway credentials must be
configured through deployment environment variables and must not be committed.

## Repository Structure

- `docs/` : SRS, interview summaries and screenshots



