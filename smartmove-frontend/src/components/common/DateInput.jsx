import { CalendarDays } from 'lucide-react';
import Input from './Input';

export default function DateInput(props) {
  return <Input type="date" icon={CalendarDays} {...props} />;
}
