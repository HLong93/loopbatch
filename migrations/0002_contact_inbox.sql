ALTER TABLE shipsite_contact_messages ADD COLUMN path TEXT NOT NULL DEFAULT '/contact/';
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT;
UPDATE shipsite_contact_messages SET payload=json_object('name',coalesce(name,''),'email',email,'message',message);
