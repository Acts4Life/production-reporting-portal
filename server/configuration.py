"""Schema validation shared by pilot startup and installation checks."""

def validate_config(config):
    def collection(items, label, children=None):
        if not isinstance(items, list) or not items:
            raise ValueError(f'{label} must be a nonempty array.')
        ids = set()
        for item in items:
            if not isinstance(item, dict) or any(not isinstance(item.get(k), str) or not item[k].strip() for k in ('id', 'name')):
                raise ValueError(f'{label} requires objects with nonempty string IDs and names.')
            if item['id'] in ids:
                raise ValueError(f'Duplicate ID in {label}.')
            ids.add(item['id'])
            if children:
                children(item)
    if not isinstance(config, dict) or config.get('schemaVersion') != '1.0':
        raise ValueError('Configuration schemaVersion must be 1.0.')
    collection(config.get('employees'), 'employees')
    collection(config.get('problems'), 'problems')
    collection(config.get('lines'), 'lines', lambda line: collection(line.get('machines'), 'machines within line',
        lambda machine: collection(machine.get('parts'), 'parts within machine')))
    return config
