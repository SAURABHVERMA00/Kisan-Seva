import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin, Phone } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Alert,
  Card,
  Checkbox,
  FormError,
  FormLabel,
  Input,
  OutlineButton,
  PasswordInput,
  PrimaryButton,
  RadioButton,
  RadioGroup,
  SearchInput,
  Select,
  Textarea,
} from '@/components/ui';
import { PreviewGroup, PreviewSection } from './PreviewSection';

const CATEGORY_OPTIONS = [
  { value: 'fertilizers', label: 'Fertilizers' },
  { value: 'insecticides', label: 'Insecticides' },
  { value: 'seeds', label: 'Seeds' },
];

/**
 * A demo form with no meaning of its own. It exists to show that the form
 * components work with React Hook Form and Zod; submitting sends nothing.
 */
const demoSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
  password: z.string().min(8, 'Use at least 8 characters'),
  category: z.string().min(1, 'Choose a category'),
  contact: z.enum(['phone', 'email'], 'Choose one option'),
  message: z.string().trim().max(200, 'Keep it under 200 characters'),
  terms: z.boolean().refine((accepted) => accepted, 'Tick the box to continue'),
});

type DemoFormValues = z.infer<typeof demoSchema>;

function DemoForm() {
  const [submitted, setSubmitted] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DemoFormValues>({
    resolver: zodResolver(demoSchema),
    defaultValues: { name: '', phone: '', password: '', category: '', message: '', terms: false },
  });

  return (
    <Card>
      <form
        noValidate
        className="grid grid-cols-1 gap-5 sm:grid-cols-2"
        onSubmit={(event) => void handleSubmit(() => setSubmitted(true))(event)}
      >
        <Input
          label="Full name"
          required
          autoComplete="name"
          {...register('name')}
          error={errors.name?.message}
        />
        <Input
          label="Mobile number"
          required
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          leftIcon={Phone}
          hint="10 digits, without +91"
          {...register('phone')}
          error={errors.phone?.message}
        />
        <PasswordInput
          label="Password"
          required
          autoComplete="new-password"
          {...register('password')}
          error={errors.password?.message}
        />
        <Select
          label="Category"
          required
          placeholder="Choose a category"
          options={CATEGORY_OPTIONS}
          {...register('category')}
          error={errors.category?.message}
        />
        <RadioGroup
          legend="Preferred contact"
          inline
          error={errors.contact?.message}
          className="sm:col-span-2"
        >
          <RadioButton label="Phone" value="phone" {...register('contact')} />
          <RadioButton label="Email" value="email" {...register('contact')} />
        </RadioGroup>
        <Textarea
          label="Message"
          hint="Optional"
          containerClassName="sm:col-span-2"
          {...register('message')}
          error={errors.message?.message}
        />
        <Checkbox
          label="I accept the terms"
          description="Required to continue."
          containerClassName="sm:col-span-2"
          {...register('terms')}
          error={errors.terms?.message}
        />

        {submitted ? (
          <Alert
            tone="success"
            title="The form is valid"
            className="sm:col-span-2"
            onDismiss={() => setSubmitted(false)}
          >
            This is a demo: nothing was sent anywhere.
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <PrimaryButton type="submit" loading={isSubmitting}>
            Validate
          </PrimaryButton>
          <OutlineButton
            onClick={() => {
              reset();
              setSubmitted(false);
            }}
          >
            Reset
          </OutlineButton>
        </div>
      </form>
    </Card>
  );
}

export function FormsPreview() {
  return (
    <PreviewSection
      id="forms"
      title="Form controls"
      description="Every control brings its own label, hint and error message, and works with React Hook Form."
    >
      <PreviewGroup label="States">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Default" placeholder="Placeholder text" />
          <Input
            label="With icon and hint"
            leftIcon={MapPin}
            placeholder="Pincode"
            hint="6 digits"
          />
          <Input label="With error" defaultValue="12" error="Enter a 6-digit pincode" />
          <Input label="Disabled" defaultValue="Cannot be changed" disabled />
          <PasswordInput label="Password" defaultValue="farmer123" />
          <SearchInput placeholder="Search products" containerClassName="self-end" />
          <Select label="Select" placeholder="Choose a category" options={CATEGORY_OPTIONS} />
          <Select
            label="Select with error"
            placeholder="Choose a category"
            options={CATEGORY_OPTIONS}
            error="Choose a category"
          />
          <Select label="Select disabled" options={CATEGORY_OPTIONS} disabled />
          <Textarea
            label="Textarea"
            placeholder="Write a note"
            containerClassName="sm:col-span-2 lg:col-span-1"
          />
          <div>
            <Checkbox label="Checkbox" description="With a description line." defaultChecked />
            <Checkbox label="Checkbox with error" error="This box must be ticked" />
            <Checkbox label="Checkbox disabled" disabled />
          </div>
          <RadioGroup legend="Radio group">
            <RadioButton name="preview-radio" label="First option" value="1" defaultChecked />
            <RadioButton name="preview-radio" label="Second option" value="2" />
            <RadioButton name="preview-radio" label="Disabled option" value="3" disabled />
          </RadioGroup>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Label and error on their own">
        <div className="flex flex-col gap-2">
          <FormLabel required>A standalone label</FormLabel>
          <FormError>A standalone error message</FormError>
        </div>
      </PreviewGroup>

      <PreviewGroup label="With React Hook Form and Zod (press Validate while empty)">
        <DemoForm />
      </PreviewGroup>
    </PreviewSection>
  );
}
