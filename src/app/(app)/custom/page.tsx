import { redirect } from 'next/navigation';

export default function CustomDateRangeRedirectPage() {
  redirect('/transactions?date=custom');
}
