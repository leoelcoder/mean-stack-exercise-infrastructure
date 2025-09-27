import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';


export class WispokEcsIamRole extends Construct {

    readonly iam_role: iam.Role;

    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id);

        this.iam_role = new iam.Role(this, 'FargateTaskRole', {
            roleName: 'fargate-task-secrets-role',
            assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
            description: 'Role para Fargate tasks que necesitan acceder a Secrets Manager',
        });

        this.iam_role.addToPolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                'secretsmanager:GetSecretValue',
                'secretsmanager:DescribeSecret',
                'secretsmanager:ListSecrets',
            ],
            resources: ['*'], // Puedes restringir esto a ARNs específicos
        }));

        this.iam_role.addToPolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: ['kms:Decrypt'],
            resources: ['*'],
            conditions: {
                StringEquals: {
                    'kms:ViaService': `secretsmanager.${process.env.CDK_DEFAULT_REGION}.amazonaws.com`
                }
            }
        }));
    }
}