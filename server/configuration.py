"""Config validation and the Machine -> Problem Type -> Component -> Part tree."""
import copy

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
    if not isinstance(config, dict) or config.get('schemaVersion') not in ('1.0', '2.0'):
        raise ValueError('Configuration schemaVersion must be 1.0 or 2.0.')
    collection(config.get('employees'), 'employees')
    collection(config.get('problems'), 'problem types')
    problem_names = {item['id']: item['name'] for item in config['problems']}

    def problem_type(item):
        if problem_names.get(item['id']) != item['name']:
            raise ValueError('Machine problem types must match the configured problem type catalog.')
        collection(item.get('components'), 'components within problem type',
                   lambda component: collection(component.get('parts'), 'parts within component'))

    def machine(item):
        if config['schemaVersion'] == '1.0':
            collection(item.get('parts'), 'parts within machine')
        else:
            collection(item.get('problemTypes'), 'problem types within machine', problem_type)

    collection(config.get('lines'), 'lines', lambda line: collection(line.get('machines'), 'machines within line', machine))
    return config


def problem_types_for_machine(machine, config):
    if not machine:
        return []
    if config['schemaVersion'] == '2.0':
        return machine['problemTypes']
    return [{**problem, 'components': [{'id': 'general', 'name': 'General', 'parts': machine['parts']}]} for problem in config['problems']]


def upgrade_config(config):
    """Preserve all existing IDs/names; never invent a real equipment mapping."""
    validate_config(config)
    result = copy.deepcopy(config)
    if result['schemaVersion'] == '2.0':
        return result
    for line in result['lines']:
        for machine in line['machines']:
            machine['problemTypes'] = copy.deepcopy(problem_types_for_machine(machine, result))
            del machine['parts']
    result['schemaVersion'] = '2.0'
    return validate_config(result)
