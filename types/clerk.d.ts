// Custom session token claims set in the Clerk dashboard (Sessions → Customize session token):
//   { "email": "{{user.primary_email_address}}" }
export {};

declare global {
  interface CustomJwtSessionClaims {
    email?: string;
  }
}
