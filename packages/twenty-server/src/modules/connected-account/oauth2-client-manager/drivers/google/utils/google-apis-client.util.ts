import {
  type OAuth2Client,
  type OAuth2ClientOptions,
} from 'google-auth-library';
import { type calendar_v3, type gmail_v1, type people_v1 } from 'googleapis';

type GmailOptions = gmail_v1.Options & { version: 'v1' };
type CalendarOptions = calendar_v3.Options & { version: 'v3' };
type PeopleOptions = people_v1.Options & { version: 'v1' };

// Load individual Google API subpaths lazily instead of importing the top-level
// googleapis barrel, which eagerly registers 300+ unrelated Google Cloud APIs.
export const createGoogleOAuth2Client = (
  options: OAuth2ClientOptions,
): OAuth2Client => {
  const { OAuth2Client: GoogleOAuth2Client } =
    require('google-auth-library') as typeof import('google-auth-library');

  return new GoogleOAuth2Client(options);
};

export const createGmailClient = (options: GmailOptions): gmail_v1.Gmail => {
  const { gmail } = require('googleapis/build/src/apis/gmail') as {
    gmail: (opts: GmailOptions) => gmail_v1.Gmail;
  };

  return gmail(options);
};

export const createGoogleCalendarClient = (
  options: CalendarOptions,
): calendar_v3.Calendar => {
  const { calendar } = require('googleapis/build/src/apis/calendar') as {
    calendar: (opts: CalendarOptions) => calendar_v3.Calendar;
  };

  return calendar(options);
};

export const createGooglePeopleClient = (
  options: PeopleOptions,
): people_v1.People => {
  const { people } = require('googleapis/build/src/apis/people') as {
    people: (opts: PeopleOptions) => people_v1.People;
  };

  return people(options);
};
