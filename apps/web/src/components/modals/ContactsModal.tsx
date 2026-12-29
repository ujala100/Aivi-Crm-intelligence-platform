import { useState } from "react";
import { PencilIcon, Trash2Icon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  linkedin: string;
  isPrimary: boolean;
}

interface ContactsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountName: string;
  primaryContactName?: string | null;
  primaryPhone?: string | null;
}

const emptyContact: Contact = {
  id: "",
  name: "",
  role: "",
  phone: "",
  email: "",
  linkedin: "",
  isPrimary: false,
};

export function ContactsModal({
  open,
  onOpenChange,
  accountName,
  primaryContactName,
  primaryPhone,
}: ContactsModalProps) {
  const [contacts, setContacts] = useState<Contact[]>(() =>
    primaryContactName
      ? [{
          ...emptyContact,
          id: "primary",
          name: primaryContactName,
          phone: primaryPhone ?? "",
          isPrimary: true,
        }]
      : []
  );

  const [form, setForm] = useState<Contact>(emptyContact);
  const [showForm, setShowForm] = useState(false);

  function handleAdd() {
    setForm(emptyContact);
    setShowForm(true);
  }

  function handleEdit(contact: Contact) {
    setForm(contact);
    setShowForm(true);
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.name.trim()) return;

    const contact = {
      ...form,
      id: form.id || crypto.randomUUID(),
      name: form.name.trim(),
    };

    setContacts((previous) => {
      const updated = contact.isPrimary
        ? previous.map((item) => ({ ...item, isPrimary: false }))
        : previous;

      const exists = updated.some((item) => item.id === contact.id);

      return exists
        ? updated.map((item) =>
            item.id === contact.id ? contact : item
          )
        : [...updated, contact];
    });

    setForm(emptyContact);
    setShowForm(false);
  }

  function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this contact?"
    );

    if (confirmed) {
      setContacts((previous) =>
        previous.filter((contact) => contact.id !== id)
      );
    }
  }

  function handleClose() {
    setShowForm(false);
    setForm(emptyContact);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) handleClose();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Contacts</DialogTitle>
          <DialogDescription>
            Manage contacts for {accountName}
          </DialogDescription>
        </DialogHeader>

        {!showForm ? (
          <div className="space-y-4">
            {contacts.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No contacts available.
              </div>
            ) : (
              contacts.map((contact) => (
                <div
                  key={contact.id}
                  className="space-y-3 rounded-xl border p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-purple-100 font-semibold text-purple-700">
                      {contact.name
                        .split(" ")
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((word) => word[0])
                        .join("")
                        .toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{contact.name}</p>

                        {contact.isPrimary && (
                          <span className="rounded-full bg-purple-100 px-2 py-1 text-xs text-purple-700">
                            Primary
                          </span>
                        )}
                      </div>

                      {contact.role && (
                        <p className="text-sm text-muted-foreground">
                          {contact.role}
                        </p>
                      )}

                      {contact.phone && (
                        <p className="text-sm">{contact.phone}</p>
                      )}

                      {contact.email && (
                        <p className="break-all text-sm">{contact.email}</p>
                      )}

                      {contact.linkedin && (
                        <a
                          href={contact.linkedin}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all text-sm text-purple-700 underline"
                        >
                          LinkedIn Profile
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleEdit(contact)}
                    >
                      <PencilIcon className="size-3.5" />
                      Edit
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(contact.id)}
                    >
                      <Trash2Icon className="size-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))
            )}

            <Button
              type="button"
              variant="outline"
              className="w-full border-dashed text-purple-700"
              onClick={handleAdd}
            >
              <PlusIcon className="size-4" />
              Add Contact
            </Button>

            <div className="flex justify-end border-t pt-4">
              <Button variant="outline" onClick={handleClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="font-semibold">
              {form.id ? "Edit Contact" : "Add Contact"}
            </h3>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Contact Name *
              </label>
              <Input
                placeholder="Enter contact name"
                value={form.name}
                required
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Contact Role / Designation
              </label>
              <Input
                placeholder="e.g. Placement Officer"
                value={form.role}
                onChange={(event) =>
                  setForm({ ...form, role: event.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Phone Number
              </label>
              <Input
                type="tel"
                placeholder="+91"
                value={form.phone}
                onChange={(event) =>
                  setForm({ ...form, phone: event.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Email Address
              </label>
              <Input
                type="email"
                placeholder="name@example.com"
                value={form.email}
                onChange={(event) =>
                  setForm({ ...form, email: event.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                LinkedIn URL
              </label>
              <Input
                type="url"
                placeholder="https://linkedin.com/in/..."
                value={form.linkedin}
                onChange={(event) =>
                  setForm({ ...form, linkedin: event.target.value })
                }
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPrimary}
                onChange={(event) =>
                  setForm({
                    ...form,
                    isPrimary: event.target.checked,
                  })
                }
              />
              Set as primary contact
            </label>

            <div className="flex justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>

              <Button type="submit">
                Save Contact
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}