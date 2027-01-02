import { useEffect, useState } from "react";
import { PencilIcon, Trash2Icon, PlusIcon } from "lucide-react";
import { useApiClient, ApiError } from "@/lib/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";
import { useSignedInSession } from "@/lib/session";
import { queryKeys } from "@/lib/queryKeys";
import type { Workspace } from "@aivi/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";

interface Contact {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  linkedin_url?: string;
  is_primary?: boolean;
}

interface AccountResponse {
  account: {
    version: number;
    contacts_json: Contact[];
  };
}

interface ContactsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountId: string;
  accountName: string;
  primaryContactName?: string | null;
  primaryPhone?: string | null;
  workspace: Workspace;
}

const emptyContact: Contact = {
  name: "",
  role: "",
  phone: "",
  email: "",
  linkedin_url: "",
  is_primary: false
};

export function ContactsModal({
  open,
  onOpenChange,
  accountId,
  accountName,
  workspace
}: ContactsModalProps) {

  const api = useApiClient();
  const queryClient = useQueryClient();
  const { user } = useSignedInSession();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [version, setVersion] = useState<number | null>(null);
  const [form, setForm] = useState<Contact>(emptyContact);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const path = `/accounts/${encodeURIComponent(accountId)}`;

  async function loadContacts() {
    const result = await api.get<AccountResponse>(path);
    const account = result.data.account;

    setContacts(account.contacts_json ?? []);
    setVersion(account.version);
  }

  useEffect(() => {
    if (!open) return;

    setContacts([]);
    setVersion(null);
    setShowForm(false);
    setForm(emptyContact);
    setEditIndex(null);
    setError("");
    setLoading(true);

    api.get<AccountResponse>(path)
      .then((result) => {
        setContacts(result.data.account.contacts_json ?? []);
        setVersion(result.data.account.version);
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load contacts."
        );
      })
      .finally(() => setLoading(false));
  }, [open, path, api]);

  function handleAdd() {
    setForm(emptyContact);
    setEditIndex(null);
    setError("");
    setShowForm(true);
  }

  function handleEdit(contact: Contact, index: number) {
    setForm({ ...emptyContact, ...contact });
    setEditIndex(index);
    setError("");
    setShowForm(true);
  }

  async function updateContacts(updated: Contact[]) {
    if (version === null) {
      setError("Account version is missing.");
      return false;
    }

    setSaving(true);
    setError("");

    try {
      await api.patch(path, {
        version,
        contacts_json: updated
      });

      await loadContacts();

await queryClient.invalidateQueries({
  queryKey: queryKeys.accounts(user.uid, workspace)
});

return true;

    } catch (err) {
      if (err instanceof ApiError && err.isConflict) {
        try {
          await loadContacts();
          setError(
            "Account changed. Contacts were refreshed. Please try again."
          );
        } catch {
          setError("Could not refresh contacts.");
        }
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to update contacts."
        );
      }

      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!form.name.trim() || saving) return;

    const optional = (value?: string) =>
      value?.trim() || undefined;

    const contact: Contact = {
      name: form.name.trim(),
      role: optional(form.role),
      phone: optional(form.phone),
      email: optional(form.email),
      linkedin_url: optional(form.linkedin_url),
      is_primary: form.is_primary ?? false
    };

    let updated = [...contacts];

    if (contact.is_primary) {
      updated = updated.map((item) => ({
        ...item,
        is_primary: false
      }));
    }

    if (editIndex !== null) {
      updated[editIndex] = contact;
    } else {
      updated.push(contact);
    }

    const saved = await updateContacts(updated);

    if (saved) {
      setForm(emptyContact);
      setEditIndex(null);
      setShowForm(false);
    }
  }

  async function handleDelete(index: number) {
    if (saving) return;

    if (!window.confirm("Delete this contact?")) return;

    await updateContacts(
      contacts.filter((_, i) => i !== index)
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Contacts</DialogTitle>
          <DialogDescription>
            Manage contacts for {accountName}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="text-sm text-red-500" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p>Loading contacts...</p>
        ) : !showForm ? (
          <div className="space-y-4">
            {contacts.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No contacts available.
              </p>
            )}

            {contacts.map((contact, index) => (
              <div
                key={index}
                className="rounded-lg border p-4 space-y-2"
              >
                <p className="font-semibold">
                  {contact.name}
                  {contact.is_primary && " (Primary)"}
                </p>

                {contact.role && <p>{contact.role}</p>}
                {contact.phone && <p>{contact.phone}</p>}
                {contact.email && <p>{contact.email}</p>}

                {contact.linkedin_url && (
                  <a
                    href={contact.linkedin_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-purple-700 underline"
                  >
                    LinkedIn Profile
                  </a>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => handleEdit(contact, index)}
                  >
                    <PencilIcon className="size-4" />
                    Edit
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleDelete(index)}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </Button>
                </div>
              </div>
            ))}

            <Button
              variant="outline"
              className="w-full"
              onClick={handleAdd}
            >
              <PlusIcon className="size-4" />
              Add Contact
            </Button>

            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <h3 className="font-semibold">
              {editIndex !== null ? "Edit Contact" : "Add Contact"}
            </h3>

            <Input
              placeholder="Contact Name"
              required
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
            />

            <Input
              placeholder="Role / Designation"
              value={form.role ?? ""}
              onChange={(e) =>
                setForm({ ...form, role: e.target.value })
              }
            />

            <Input
              type="tel"
              placeholder="Phone Number"
              value={form.phone ?? ""}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value })
              }
            />

            <Input
              type="email"
              placeholder="Email Address"
              value={form.email ?? ""}
              onChange={(e) =>
                setForm({ ...form, email: e.target.value })
              }
            />

            <Input
              type="url"
              placeholder="LinkedIn URL"
              value={form.linkedin_url ?? ""}
              onChange={(e) =>
                setForm({ ...form, linkedin_url: e.target.value })
              }
            />

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_primary ?? false}
                onChange={(e) =>
                  setForm({
                    ...form,
                    is_primary: e.target.checked
                  })
                }
              />
              Primary Contact
            </label>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Contact"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}