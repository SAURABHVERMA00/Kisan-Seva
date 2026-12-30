import { Search } from 'lucide-react';
import { Input, type InputProps } from './Input';

export interface SearchInputProps extends Omit<InputProps, 'type' | 'leftIcon' | 'label'> {
  /** Read by screen readers; a search box usually has no visible label. */
  label?: string;
}

/** A search box. It only collects text; what is searched is up to the page using it. */
export function SearchInput({
  label = 'Search',
  placeholder = 'Search',
  ...rest
}: SearchInputProps) {
  return (
    <Input type="search" leftIcon={Search} aria-label={label} placeholder={placeholder} {...rest} />
  );
}
